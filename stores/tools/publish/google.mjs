import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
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

// A release can stage its screenshots and signed bundle in one Play edit.
export async function stageGoogleImages({ packageName, editPath, prepared, request, verifyOnly = false, log = console.log }) {
  let changed = 0;
  const { listings = [] } = await request('GET', editPath + '/listings');
  const available = new Set(listings.map(listing => listing.language));
  const missing = [...new Set(prepared.map(group => group.locale))].filter(locale => !available.has(locale));
  if (missing.length) {
    throw Error(packageName + ': add store listing translations in Play Console for ' + missing.join(', ') + ' before publishing their images.');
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
  return { changed, unchanged: prepared.length - changed };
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
    const { changed, unchanged } = await stageGoogleImages({ packageName, editPath, prepared, request, log });
    if (changed) {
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
