import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import instruments from '../../../app/instruments.json' with { type: 'json' };
import play from '../../../scripts/google-play/publish.cjs';
import rules from '../../google-play/requirements.json' with { type: 'json' };

const types = new Map([
  ['featureGraphic', { minCount: 1, maxCount: 1, ...rules.commonAssets['icon/feature-graphic-1024x500.png'] }],
  ['phoneScreenshots', rules.screenshotGroups.phone],
  ['sevenInchScreenshots', rules.screenshotGroups['tablet-7']],
  ['tenInchScreenshots', rules.screenshotGroups['tablet-10']]
]);
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const jpegSignature = Buffer.from('ffd8ff', 'hex');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export async function prepareGoogleImages(groups) {
  if (!Array.isArray(groups) || !groups.length) throw Error('No Google Play image groups selected.');
  const prepared = [];
  const seen = new Set();
  for (const { locale, type, files } of groups) {
    const label = locale + '/' + type;
    const rule = types.get(type);
    if (!rule) throw Error('Unsupported Google Play image type: ' + type);
    if (typeof locale !== 'string' || !Intl.getCanonicalLocales(locale).length) throw Error('Invalid Google Play locale.');
    if (seen.has(label)) throw Error('Duplicate Google Play image group: ' + label);
    seen.add(label);
    if (!Array.isArray(files) || files.length < rule.minCount || files.length > rule.maxCount) {
      throw Error(label + ': expected ' + rule.minCount + '–' + rule.maxCount + ' images.');
    }
    const images = [];
    for (const asset of files) {
      const file = typeof asset === 'string' ? asset : asset.path;
      const bytes = await readFile(file);
      let mime;
      if (bytes.subarray(0, 8).equals(pngSignature)) mime = 'image/png';
      else if (bytes.subarray(0, 3).equals(jpegSignature)) mime = 'image/jpeg';
      else throw Error('Expected a PNG or JPEG file: ' + file);
      if (bytes.length > rule.maxBytes) throw Error('Google Play image is too large: ' + file);
      const sha256 = digest(bytes);
      if (typeof asset !== 'string' && sha256 !== asset.sha256) throw Error('Image differs from the validated inventory: ' + file);
      images.push({ file, mime, sha256 });
    }
    prepared.push({ locale, type, label, images });
  }
  return prepared;
}

function matchesOrder(remote, images) {
  return remote.length === images.length && images.every((image, i) => remote[i].sha256 === image.sha256);
}

async function readListingCopy(packageName, language) {
  const app = Object.values(instruments).find(instrument => instrument.appId === packageName);
  if (!app) throw Error('Unknown Google Play application: ' + packageName);
  const file = new URL('../../google-play/' + app.iconKey + '/' + language + '/README.md', import.meta.url);
  const markdown = (await readFile(file, 'utf8')).replaceAll('\r\n', '\n');
  const sections = new Map();
  for (const [, title, content] of markdown.matchAll(/^### ([^\n]+?)(?: — [^\n]+)?\n\n```text\n([\s\S]*?)\n```$/gm)) {
    if (sections.has(title)) throw Error('Duplicate listing field: ' + file.pathname + ' · ' + title);
    sections.set(title, content);
  }
  function field(title, maxLength) {
    const value = sections.get(title);
    if (!value?.trim() || [...value].length > maxLength) throw Error('Invalid or missing listing field: ' + file.pathname + ' · ' + title);
    return value;
  }
  return { language, title: field("Nom de l'application", 30),
    shortDescription: field('Brève description', 80), fullDescription: field('Description complète', 4000) };
}

// A release can stage its screenshots and signed bundle in one Play edit.
export async function stageGoogleImages({ packageName, editPath, prepared, request, verifyOnly = false, log = console.log }) {
  let changed = 0;
  const { listings = [] } = await request('GET', editPath + '/listings');
  const available = new Set(listings.map(listing => listing.language));
  const missing = [...new Set(prepared.map(group => group.locale))].filter(locale => !available.has(locale));
  if (verifyOnly && missing.length) {
    throw Error(packageName + ': the release is in review and Play has not exposed the listing for ' + missing.join(', ') + '. Retry after the review completes.');
  }
  for (const locale of missing) {
    const copy = await readListingCopy(packageName, locale);
    const listing = await request('PUT', editPath + '/listings/' + encodeURIComponent(locale), copy);
    if (!Object.entries(copy).every(([key, value]) => listing?.[key] === value)) {
      throw Error(packageName + ': Google Play did not stage the expected listing for ' + locale);
    }
    log(packageName + ' ' + locale + ': staged new listing translation.');
  }
  for (const { locale, type, label, images } of prepared) {
    const endpoint = editPath + '/listings/' + encodeURIComponent(locale) + '/' + type;
    try {
      const { images: current = [] } = await request('GET', endpoint);
      if (matchesOrder(current, images)) {
        log(packageName + ' ' + label + ' is up to date.');
        continue;
      }
      if (verifyOnly) throw Error('The release is in review and Play has not exposed the requested gallery. Retry after the review completes.');
      if (current.length) await request('DELETE', endpoint);
      // The upload API appends images in call order. The edit only becomes visible at commit.
      for (const image of images) {
        const bytes = await readFile(image.file);
        if (digest(bytes) !== image.sha256) throw Error('Image changed during publication: ' + image.file);
        const { image: received } = await request('POST', '/upload' + endpoint + '?uploadType=media', bytes, image.mime);
        if (received?.sha256 !== image.sha256) throw Error('Upload checksum mismatch for ' + image.file);
      }
      const { images: staged = [] } = await request('GET', endpoint);
      if (!matchesOrder(staged, images)) throw Error('Google Play did not stage the expected ordered image set.');
      changed++;
      log(packageName + ' ' + label + ': staged ' + images.length + ' images.');
    } catch (error) {
      throw Error(packageName + ' ' + label + ': ' + error.message, { cause: error });
    }
  }
  return { changed, unchanged: prepared.length - changed, createdListings: missing.length };
}

export async function publishGoogle({ packageName, groups, token = process.env.PLAY_ACCESS_TOKEN,
  request, log = console.log }) {
  if (!packageName) throw Error('Missing Google Play package name.');
  const prepared = await prepareGoogleImages(groups);
  if (!request && !token) throw Error('Missing PLAY_ACCESS_TOKEN for Google Play.');
  request ??= play.playClient(token);
  const base = '/androidpublisher/v3/applications/' + encodeURIComponent(packageName) + '/edits';
  const edit = await request('POST', base, {});
  if (!edit.id) throw Error('Google Play did not return an edit ID.');
  const editPath = base + '/' + encodeURIComponent(edit.id);
  let committed = false;
  try {
    const { changed, unchanged, createdListings } = await stageGoogleImages({ packageName, editPath, prepared, request, log });
    if (changed || createdListings) {
      await request('POST', editPath + ':validate');
      await request('POST', editPath + ':commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW');
      committed = true;
      log(packageName + ': Google Play accepted the image edit.');
    }
    return { changed, unchanged, committed };
  } finally {
    if (!committed) {
      await request('DELETE', editPath).catch(error => console.warn('Could not discard Google Play edit:', error.message));
    }
  }
}
