import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import instruments from '../../../app/instruments.json' with {type: 'json'};
import releaseNotes from '../../../scripts/google-play/notes.cjs';
import playRules from '../../google-play/requirements.json' with {type: 'json'};

const require = createRequire(import.meta.url);
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const appleLocales = {
  ar: 'ar-SA', 'hi-IN': 'hi', 'it-IT': 'it', 'ja-JP': 'ja',
  'ko-KR': 'ko', 'ru-RU': 'ru', 'zh-CN': 'zh-Hans'
};
const banner = 'feature-graphic-1024x500.png';
const playDevices = {
  phone: {type: 'phoneScreenshots', rule: playRules.screenshotGroups.phone},
  'tablet-7': {type: 'sevenInchScreenshots', rule: playRules.screenshotGroups['tablet-7']},
  'tablet-10': {type: 'tenInchScreenshots', rule: playRules.screenshotGroups['tablet-10']},
  'feature-graphic': {
    type: 'featureGraphic', folder: 'icon', filename: banner,
    rule: {...playRules.commonAssets['icon/' + banner], minCount: 1, maxCount: 1}
  }
};
const appleScreenshot = {minCount: 1, maxCount: 10, formats: ['png', 'jpeg'], alpha: false};
// Accepted master sizes for Apple's 6.9-inch iPhone and 13-inch iPad screenshot slots.
const appleDevices = {
  iphone: {type: 'iphone', rule: {...appleScreenshot, sizes: ['1260x2736', '1290x2796', '1320x2868']}},
  ipad: {type: 'ipad', rule: {...appleScreenshot, sizes: ['2048x2732', '2064x2752']}}
};
const providers = {
  'google-play': {folder: 'google-play', devices: playDevices},
  'app-store': {folder: 'apple-app-store', devices: appleDevices}
};
const locales = releaseNotes.locales.map(google => ({
  google, apple: appleLocales[google] ?? google, language: new Intl.Locale(google).language
}));
const exactDimensions = (width, height, pair) => width === pair[0] && height === pair[1];

function verifyImage(file, metadata, size, rule) {
  const {format, width, height, hasAlpha, depth, channels} = metadata;
  const fail = message => { throw new Error(file + ': ' + message); };
  const extension = path.extname(file).toLowerCase();
  if (!rule.formats.includes(format) || (format === 'jpeg' ? !['.jpg', '.jpeg'].includes(extension) : extension !== '.png')) {
    fail('File format and extension must match an accepted PNG or JPEG.');
  }
  if (hasAlpha !== rule.alpha) fail('Images must not contain an alpha channel.');
  if (depth !== 'uchar' || channels !== 3) fail('Expected an 8-bit RGB image.');
  if (rule.maxBytes && size > rule.maxBytes) fail('File exceeds the size limit of ' + rule.maxBytes + ' bytes.');
  if (rule.dimensions && !exactDimensions(width, height, rule.dimensions)) fail('Expected ' + rule.dimensions.join('x') + '.');
  const short = Math.min(width, height), long = Math.max(width, height);
  if (rule.minEdge && short < rule.minEdge || rule.maxEdge && long > rule.maxEdge) fail('Image dimensions are outside the configured range.');
  if (rule.ratios && !rule.ratios.some(([x, y]) => width * y === height * x)) fail('Unexpected aspect ratio.');
  if (rule.sizes && !rule.sizes.includes(short + 'x' + long)) fail('Unsupported screenshot dimensions ' + width + 'x' + height + '.');
  const namedSize = /-(\d+)x(\d+)\.[^.]+$/i.exec(file);
  if (namedSize && !exactDimensions(width, height, namedSize.slice(1).map(Number))) fail('Filename dimensions differ from actual image pixels.');
}

async function readImage(directory, name, rule) {
  const file = path.join(directory, name), bytes = await readFile(file);
  const sharp = require('sharp');
  let metadata;
  try {
    const image = sharp(bytes, {failOn: 'warning'});
    metadata = await image.metadata();
    verifyImage(file, metadata, bytes.length, rule);
    // Force a full decode so truncated image data cannot replace a valid remote set.
    await image.resize(1, 1, {fit: 'fill'}).raw().toBuffer();
  } catch (error) {
    throw new Error('Invalid store asset ' + file + ': ' + error.message, {cause: error});
  }
  return {
    path: file, name, size: bytes.length, width: metadata.width, height: metadata.height,
    mimeType: 'image/' + metadata.format,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    md5: createHash('md5').update(bytes).digest('hex')
  };
}

// Include malformed image candidates so incremental runs fail validation instead of silently ignoring them.
export function isUploadFile(group, basename) {
  if (group.device === 'feature-graphic') return basename === banner;
  return /\.(png|jpe?g|webp|gif|avif|heic|tiff?|bmp|svg)$/i.test(basename);
}

async function listImages(group, spec) {
  const {directory} = group;
  let entries;
  try { entries = await readdir(directory, {withFileTypes: true}); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const ordered = [];
  for (const entry of entries) {
    if (!isUploadFile(group, entry.name)) continue;
    if (!entry.isFile()) throw new Error('Expected a regular image file: ' + path.join(directory, entry.name));
    if (spec.filename) return [entry.name];
    const match = /^(\d+)[-_].+\.(png|jpe?g)$/i.exec(entry.name);
    if (!match) throw new Error('Use an ordered screenshot filename such as 01-map.png: ' + path.join(directory, entry.name));
    ordered.push({number: Number(match[1]), name: entry.name});
  }
  ordered.sort((a, b) => a.number - b.number);
  if (new Set(ordered.map(item => item.number)).size !== ordered.length) throw new Error('Duplicate screenshot sequence number in ' + directory);
  return ordered.map(item => item.name);
}

/** Return only complete, nonempty provider groups. includeGroup is evaluated before reading any images. */
export async function discoverInventory({root = repository, provider = 'all', instrument = 'all', locale = 'all', device = 'all', includeGroup} = {}) {
  const chosenInstrument = instrument === 'bass-4' ? 'bass' : instrument;
  if (provider !== 'all' && !Object.hasOwn(providers, provider)) throw new Error('Unknown store provider: ' + provider);
  const apps = Object.values(instruments).filter(app => chosenInstrument === 'all' || chosenInstrument === app.iconKey);
  if (!apps.length) throw new Error('Unknown instrument: ' + instrument);
  const chosenLocales = locales.filter(item => locale === 'all' || Object.values(item).includes(locale));
  if (!chosenLocales.length) throw new Error('Unknown listing locale: ' + locale);
  const chosenProviders = Object.entries(providers).filter(([id]) => provider === 'all' || provider === id);
  if (device !== 'all' && !chosenProviders.some(([, p]) => Object.hasOwn(p.devices, device))) throw new Error('Unsupported store device: ' + device);

  const groups = [], skipped = [];
  for (const [id, profile] of chosenProviders) {
    const devices = Object.entries(profile.devices).filter(([key]) => device === 'all' || device === key);
    for (const app of apps) {
      for (const language of chosenLocales) {
        const destination = id === 'google-play' ? language.google : language.apple;
        const listing = path.resolve(root, 'stores', profile.folder, app.iconKey, destination);
        for (const [key, spec] of devices) {
          const directory = path.join(listing, spec.folder ?? key);
          const group = {provider: id, instrument: app.iconKey, appId: app.appId, locale: destination, sourceLocale: destination, device: key, type: spec.type, directory};
          if (includeGroup && !includeGroup(group)) continue;
          const names = await listImages(group, spec);
          if (!names.length) {
            skipped.push({...group, reason: 'No prepared images'});
            continue;
          }
          if (names.length < spec.rule.minCount || names.length > spec.rule.maxCount) {
            throw new Error(directory + ': expected ' + spec.rule.minCount + '–' + spec.rule.maxCount + ' images, found ' + names.length);
          }
          const files = [];
          for (const name of names) files.push(await readImage(directory, name, spec.rule));
          if (id === 'app-store' && new Set(files.map(file => [file.width, file.height].sort((a, b) => a - b).join('x'))).size !== 1) {
            throw new Error(directory + ': screenshots must share one device resolution.');
          }
          groups.push({...group, files});
        }
      }
    }
  }
  if (!includeGroup && provider !== 'all' && instrument !== 'all' && locale !== 'all' && !groups.length) {
    throw new Error('No prepared images for ' + [provider, instrument, locale, device].join('/'));
  }
  return {groups, skipped};
}
