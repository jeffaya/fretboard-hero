import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const apiOrigin = 'https://api.appstoreconnect.apple.com';
const editableStates = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'];
const availableStates = ['COMPLETE', 'PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'ACCEPTED', 'APPROVED'];
const screenshot = 'APP_SCREENSHOT';
const category = 'APP_SCREENSHOTS_AND_PREVIEWS';
const imageType = 'appAssetLibraryImages';
const placementType = 'appAssetLibraryPlacements';

function client(env, fetchImpl) {
  for (const name of ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_PRIVATE_KEY']) {
    if (!env[name]) throw new Error(`Missing ${name} for App Store Connect.`);
  }
  const key = createPrivateKey(env.ASC_PRIVATE_KEY.replaceAll('\\n', '\n'));
  let token;
  let expires = 0;
  async function request(path, method = 'GET', data) {
    const url = new URL(path, apiOrigin);
    if (url.origin !== apiOrigin) throw new Error('Unexpected App Store Connect API origin.');
    const now = Math.floor(Date.now() / 1000);
    if (now >= expires - 60) {
      expires = now + 15 * 60;
      const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
      const header = encode({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' });
      const claims = encode({ iss: env.ASC_ISSUER_ID, iat: now, exp: expires, aud: 'appstoreconnect-v1' });
      const message = header + '.' + claims;
      const signature = sign('sha256', Buffer.from(message), { key, dsaEncoding: 'ieee-p1363' });
      token = message + '.' + signature.toString('base64url');
    }
    const response = await fetchImpl(url, {
      method,
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: data ? JSON.stringify({ data }) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    if (response.status === 204) return;
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const details = payload.errors?.map(error => error.detail || error.title).join(', ');
      throw new Error(`App Store Connect ${method} ${url.pathname} (${response.status}): ${details || response.statusText}`);
    }
    return payload;
  }

  async function list(path, query = {}) {
    let page = path + '?' + new URLSearchParams(query);
    const resources = [];
    while (page) {
      const result = await request(page);
      resources.push(...result.data);
      page = result.links?.next;
    }
    return resources;
  }

  return { request, list };
}

const relation = (type, id) => ({ data: { type, id } });
const referenceFor = sha256 => 'fh-' + Buffer.from(sha256, 'hex').toString('base64url');

function planGroup(catalog, device, file, count) {
  const { width, height } = file;
  const specs = catalog.imageSpecs.filter(spec => {
    const size = spec.dimensions;
    return size && size.minWidth <= width && width <= size.maxWidth && size.minHeight <= height && height <= size.maxHeight
      && spec.mimeTypes?.includes(file.mimeType) && file.size <= spec.maxFileSize;
  });
  const specIds = new Set(specs.map(spec => spec.specId));
  const type = catalog.placementTypes.find(type => type.placementTypeId === screenshot);
  const candidates = [];
  for (const mapping of type.specMappings) {
    const group = catalog.placementProfileGroups.find(group => group.placementProfileGroupId === mapping.placementGroupId);
    const display = catalog.displayClasses.find(display => display.displayClassId === group?.displayClassId);
    const accepted = mapping.specs.filter(id => specIds.has(id));
    if (display?.deviceFamily !== device.toUpperCase() || !accepted.length) continue;
    const diagonal = Math.max(0, ...(display.screenDimensions ?? []).map(Number).filter(Number.isFinite));
    candidates.push({ groupId: mapping.placementGroupId, accepted, diagonal });
  }
  // Some historical iPad dimensions also fit an older display. Prefer the largest native profile.
  candidates.sort((first, second) => second.diagonal - first.diagonal);
  const match = candidates[0];
  const feature = catalog.features.find(feature => feature.featureId === 'APP_STORE_VERSIONS');
  const policy = feature?.placementPolicies.find(policy => policy.placementType === screenshot);
  const limit = policy?.groupLimits.find(limit => limit.groupIds.includes(match?.groupId))?.maxCount;
  if (!match || !limit || count > limit) {
    throw new Error(`Unsupported App Store screenshot group: ${device} ${width}×${height}, ${count} images.`);
  }
  return { ...match, limit };
}

async function stageImage(api, libraryId, file, fetchImpl, wait) {
  const matches = (await api.list(`/v1/appAssetLibraries/${libraryId}/images`, {
    'filter[referenceName]': file.referenceName,
    'filter[category]': category,
  })).filter(image => image.attributes.referenceName === file.referenceName && image.attributes.fileSize === file.size);
  const ready = matches.find(image => availableStates.includes(image.attributes.state));
  if (ready) return ready;
  let image = matches.find(image => image.attributes.state === 'UPLOAD_COMPLETE');
  if (!image) {
    const bytes = await readFile(file.path);
    if (createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new Error(`File changed during upload: ${file.path}`);
    // A previous interruption may have left expiring, signed upload URLs. Start from a fresh reservation.
    for (const stale of matches.filter(image => ['AWAITING_UPLOAD', 'FAILED'].includes(image.attributes.state))) {
      await api.request('/v1/appAssetLibraryImages/' + stale.id, 'DELETE');
    }
    if (matches.some(image => image.attributes.state === 'REJECTED')) {
      throw new Error(`App Review rejected ${file.path}. Replace the image before uploading it again.`);
    }
    image = (await api.request('/v1/appAssetLibraryImages', 'POST', {
      type: imageType,
      attributes: { referenceName: file.referenceName, fileName: basename(file.path), fileSize: bytes.length, category },
      relationships: { assetLibrary: relation('appAssetLibraries', libraryId) },
    })).data;
    const parts = [...image.attributes.uploadOperations].sort((a, b) => a.offset - b.offset);
    let end = 0;
    for (const part of parts) {
      if (part.offset !== end || !Number.isInteger(part.length) || part.length < 1 || part.offset + part.length > bytes.length) {
        throw new Error(`Invalid App Store upload range for ${file.path}.`);
      }
      end = part.offset + part.length;
      const headers = Object.fromEntries(part.requestHeaders.map(header => [header.name, header.value]));
      const response = await fetchImpl(part.url, {
        method: part.method, headers, body: bytes.subarray(part.offset, end), redirect: 'error', signal: AbortSignal.timeout(90_000),
      });
      if (!response.ok) throw new Error(`App Store image upload failed (${response.status}) for ${file.path}.`);
    }
    if (end !== bytes.length) throw new Error(`Incomplete upload operations for ${file.path}.`);
    image = (await api.request('/v1/appAssetLibraryImages/' + image.id, 'PATCH', {
      type: imageType, id: image.id, attributes: { uploaded: true },
    })).data;
  }
  for (let attempt = 0; attempt <= 120; attempt++) {
    if (availableStates.includes(image.attributes.state)) return image;
    if (image.attributes.state !== 'UPLOAD_COMPLETE') {
      throw new Error(`App Store image ${file.path}: ${image.attributes.state} ${JSON.stringify(image.attributes.stateDetails ?? '')}`);
    }
    if (attempt === 120) break;
    await wait(5_000);
    image = (await api.request('/v1/appAssetLibraryImages/' + image.id)).data;
  }
  throw new Error(`Apple is still processing ${file.path}. Rerun to resume this upload.`);
}

async function verifyPlacement(api, placement, wait) {
  for (let attempt = 0; attempt <= 120; attempt++) {
    const { state, stateDetails } = placement.attributes;
    if (state?.startsWith('PARENT_')) return;
    if (state !== 'ASSET_PROCESSING') {
      throw new Error(`App Store placement ${placement.id}: ${state} ${JSON.stringify(stateDetails ?? '')}`);
    }
    if (attempt === 120) break;
    await wait(5_000);
    placement = (await api.request('/v1/appAssetLibraryPlacements/' + placement.id)).data;
  }
  throw new Error(`Apple is still processing screenshot placement ${placement.id}. Rerun to resume.`);
}

async function replacePlacements(api, group, imageIds, wait) {
  const surface = relation('appStoreVersionLocalizations', group.localizationId);
  const path = `/v1/appStoreVersionLocalizations/${group.localizationId}/placements`;
  const list = () => api.list(path, {
    'filter[placementGroup]': group.groupId, sort: 'placementGroupPosition', include: 'image',
  });
  const isScreenshot = placement => placement.attributes.placementType === screenshot;
  const getImageId = placement => placement.relationships.image.data.id;
  const existing = (await list()).filter(isScreenshot);
  const retained = new Map();
  const obsolete = [];
  for (const placement of existing) {
    const imageId = getImageId(placement);
    if (placement.attributes.state === 'FAILED') {
      obsolete.unshift(placement.id);
    } else if (imageIds.includes(imageId) && !retained.has(imageId)) {
      await verifyPlacement(api, placement, wait);
      retained.set(imageId, placement.id);
    } else {
      obsolete.push(placement.id);
    }
  }

  let count = existing.length;
  async function removeObsolete() {
    await api.request('/v1/appAssetLibraryPlacements/' + obsolete.shift(), 'DELETE');
    count--;
  }
  for (const imageId of imageIds) {
    if (retained.has(imageId)) continue;
    // Every replacement image has finished processing before a slot in a full draft is freed.
    if (count >= group.limit) await removeObsolete();
    const created = (await api.request('/v1/appAssetLibraryPlacements', 'POST', {
      type: placementType, attributes: { placementGroup: group.groupId, placementType: screenshot },
      relationships: { appStoreVersionLocalization: surface, image: relation(imageType, imageId) },
    })).data;
    await verifyPlacement(api, created, wait);
    retained.set(imageId, created.id);
    count++;
  }
  while (obsolete.length) await removeObsolete();

  const placements = await list();
  const ordered = imageIds.map(id => retained.get(id));
  const active = placements.filter(isScreenshot);
  if (active.length !== ordered.length || active.some(placement => !ordered.includes(placement.id))) {
    throw new Error('App Store screenshot placements changed during publication. Rerun to reconcile the draft.');
  }
  if (active.some((placement, index) => placement.id !== ordered[index])) {
    let position = 0;
    // Ordering is group-wide. Preserve all other media (including preview videos) in their original slots.
    const ids = placements.map(placement => isScreenshot(placement) ? ordered[position++] : placement.id);
    await api.request('/v1/appAssetLibraryPlacementOrderingRequests', 'POST', {
      type: 'appAssetLibraryPlacementOrderingRequests', attributes: { placementGroup: group.groupId },
      relationships: { orderedPlacements: { data: ids.map(id => ({ type: placementType, id })) }, appStoreVersionLocalization: surface },
    });
    const result = (await list()).filter(isScreenshot);
    if (result.length !== imageIds.length || result.some((placement, index) => getImageId(placement) !== imageIds[index])) {
      throw new Error('App Store screenshot order did not match the local selection.');
    }
  }
}

export async function publishApple({ bundleId, version, groups, env = process.env, fetchImpl = fetch, log = console.log, wait = delay }) {
  if (!bundleId || !groups?.length) throw new Error('An Apple bundle ID and at least one screenshot group are required.');
  const api = client(env, fetchImpl);
  const apps = await api.list('/v1/apps', { 'filter[bundleId]': bundleId });
  if (apps.length !== 1 || apps[0].attributes.bundleId !== bundleId) throw new Error(`Cannot find a unique Apple app for ${bundleId}.`);
  const appId = apps[0].id;
  const query = { 'filter[platform]': 'IOS', 'filter[appVersionState]': editableStates.join(',') };
  if (version) query['filter[versionString]'] = version;
  const versions = (await api.list(`/v1/apps/${appId}/appStoreVersions`, query)).filter(item =>
    item.attributes.platform === 'IOS' && editableStates.includes(item.attributes.appVersionState)
    && (!version || item.attributes.versionString === version));
  if (versions.length !== 1) {
    throw new Error(`Expected one editable iOS version for ${bundleId}${version ? ' ' + version : ''}, found ${versions.length}.`);
  }
  const target = versions[0];
  const locales = await api.list(`/v1/appStoreVersions/${target.id}/appStoreVersionLocalizations`);
  const library = (await api.request(`/v1/apps/${appId}/assetLibrary`)).data;
  const catalog = (await api.list('/v1/appAssetLibraryRefData', { 'filter[features]': 'APP_STORE_VERSIONS' }))[0].attributes;
  const plans = [];
  for (const group of groups) {
    const locale = locales.find(locale => locale.attributes.locale === group.locale);
    if (!locale) throw new Error(`Add the ${group.locale} localization to the editable iOS version of ${bundleId} first.`);
    if (!['iphone', 'ipad'].includes(group.device) || !group.files?.length) throw new Error('Missing Apple device or screenshots.');
    const files = [];
    let profile;
    for (const file of group.files) {
      const match = planGroup(catalog, group.device, file, group.files.length);
      if (profile && match.groupId !== profile.groupId) throw new Error(`Mixed Apple display groups for ${group.locale}/${group.device}.`);
      profile = match;
      const referenceName = referenceFor(file.sha256);
      if (files.some(file => file.referenceName === referenceName)) throw new Error(`Duplicate screenshot in ${group.locale}/${group.device}.`);
      files.push({ ...file, referenceName, accepted: match.accepted });
    }
    if (plans.some(plan => plan.localizationId === locale.id && plan.groupId === profile.groupId)) throw new Error('Duplicate Apple placement group.');
    plans.push({ ...profile, locale: group.locale, localizationId: locale.id, files });
  }

  const staged = new Map();
  for (const group of plans) {
    for (const file of group.files) {
      if (!staged.has(file.referenceName)) staged.set(file.referenceName, await stageImage(api, library.id, file, fetchImpl, wait));
      if (!file.accepted.includes(staged.get(file.referenceName).attributes.specId)) {
        throw new Error(`Apple detected an incompatible screenshot specification for ${file.path}.`);
      }
    }
  }
  for (const group of plans) {
    await replacePlacements(api, group, group.files.map(file => staged.get(file.referenceName).id), wait);
    log(`App Store Connect: ${bundleId} ${target.attributes.versionString} ${group.locale}/${group.groupId}: ${group.files.length} screenshots.`);
  }
}
