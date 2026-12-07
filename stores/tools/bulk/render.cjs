const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const wordmarks = require('../../../web/core/product-wordmarks.js');
const translations = require('./render-copy.json');

const root = path.resolve(__dirname, '../../..');
const listings = path.join(root, 'stores/google-play');
const artwork = path.join(listings, 'guitar/en-US/source/layout/assets');
const scenes = ['01-routine', '02-triads', '03-pentatonic', '04-feedback', '05-quiz', '06-tuner', '07-map', '08-circle'];
const instruments = { guitar: 'Guitar', bass: 'Bass', ukulele: 'Ukulele' };
const fonts = {
  ar: 'Noto Sans Arabic', 'bn-BD': 'Noto Sans Bengali', 'hi-IN': 'Noto Sans Devanagari',
  'ja-JP': 'Noto Sans CJK JP', 'ko-KR': 'Noto Sans CJK KR', 'zh-CN': 'Noto Sans CJK SC'
};
const width = 1080, height = 1920;
const screenWidth = 672, screenHeight = 1248;
const frame = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="718" height="1294"><defs>
  <linearGradient id="f" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#00f0ff"/><stop offset=".4" stop-color="#6854ff"/><stop offset="1" stop-color="#dc18fa"/></linearGradient>
  <filter id="h" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6"/></filter></defs>
  <rect x="19" y="19" width="680" height="1256" rx="30" fill="#4937ee" filter="url(#h)"/>
  <rect x="19" y="19" width="680" height="1256" rx="30" fill="url(#f)"/></svg>`);
const roundedClip = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${screenWidth}" height="${screenHeight}"><rect width="100%" height="100%" rx="26" fill="white"/></svg>`);

function memoize(map, key, make) {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
}

// The existing English and French panoramas are the approved masters, including their line breaks.
async function loadCopy(instrument, locale) {
  if (locale === 'en-US' || locale === 'fr-FR') {
    const html = await fs.readFile(path.join(listings, instrument, locale, 'source/layout/panorama.html'), 'utf8');
    const cards = new Map();
    for (const match of html.matchAll(/<article\b[^>]*data-id="([^"]+)"[^>]*>\s*<h1><span>([^<]+)<\/span><span>([^<]+)<\/span><\/h1>\s*<p class="subtitle">([^<]+)<\/p>/g)) {
      cards.set(match[1], match.slice(2));
    }
    return scenes.map(scene => {
      if (!cards.has(scene)) throw Error(`Missing approved ${instrument}/${locale} copy for ${scene}`);
      return cards.get(scene);
    });
  }
  if (Object.hasOwn(translations.cards, locale)) return translations.cards[locale];
  const file = path.join(listings, 'guitar', locale, 'source/copy.json');
  const { cards } = JSON.parse(await fs.readFile(file, 'utf8'));
  if (instrument !== 'guitar') {
    const edit = translations.fourString[locale];
    if (!edit) throw Error(`Missing four-string copy for ${locale}`);
    if (edit.routineTitle) cards[0].splice(0, 2, ...edit.routineTitle);
    if (edit.routineSubtitle) cards[0][2] = edit.routineSubtitle;
    if (edit.mapTitle) cards[6].splice(0, 2, ...edit.mapTitle);
    if (edit.mapSubtitle) cards[6][2] = edit.mapSubtitle;
  }
  return cards;
}

function esc(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// Raw overlays avoid encoding and decoding an intermediate PNG for every layer.
async function layer(pipeline) {
  const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });
  return { input: data, raw: { width: info.width, height: info.height, channels: info.channels } };
}

function renderText(text, locale, size, color, { wrap = false, tracking = 0 } = {}) {
  const family = fonts[locale] || 'DejaVu Sans';
  const markup = `<span lang="${esc(locale)}" foreground="${color}" letter_spacing="${Math.round(tracking * 1024)}">${esc(text)}</span>`;
  const options = { text: markup, font: `${family} Bold ${size}`, rgba: true, dpi: 72 };
  if (!fonts[locale]) options.fontfile = path.join(artwork, 'headline.ttf');
  if (wrap) Object.assign(options, { width: 952, wrap: 'word-char', align: 'left', spacing: 4 });
  return layer(sharp({ text: options }));
}

async function lettering(copy, locale) {
  const initialSize = locale === 'en-US' ? 108 : 90;
  const tracking = fonts[locale] ? 0 : locale === 'en-US' ? -4 : -3;
  const colors = ['#ffffff', '#00e5ef'];
  let size = initialSize;
  let titles;
  do {
    titles = await Promise.all(copy.slice(0, 2).map((line, i) => renderText(line, locale, size, colors[i], { tracking })));
    const widest = Math.max(...titles.map(t => t.raw.width));
    if (widest <= 952) break;
    size = Math.floor(size * 950 / widest);
    if (size < 30) throw Error(`Poster heading too wide: ${copy[0]} / ${copy[1]}`);
  } while (true);
  const align = item => locale === 'ar' ? width - 64 - item.raw.width : 64;
  const lineHeight = Math.round(initialSize * 1.06);
  const labels = titles.map((item, i) => ({ ...item, left: align(item), top: 64 + i * lineHeight + Math.round((lineHeight - item.raw.height) / 2) }));
  const subtitle = await renderText(copy[2], locale, 43, '#ffffff', { wrap: true, tracking: fonts[locale] ? 0 : -1.5 });
  if (subtitle.raw.height > 211 || subtitle.raw.width > 952) throw Error(`Poster subtitle exceeds the available space: ${copy[2]}`);
  labels.push({ ...subtitle, left: align(subtitle), top: 367 });
  return labels;
}

async function makeBackgrounds() {
  // Slice after resizing so every panel uses the same continuous artwork as the CSS panorama.
  const panorama = await layer(sharp(path.join(artwork, 'ribbon-panorama.png')).resize(width * scenes.length, height, { fit: 'fill' }).removeAlpha());
  const border = await layer(sharp(frame));
  return Promise.all(scenes.map(async (scene, index) => {
    const icon = await layer(sharp(path.join(artwork, scene + '-icon.png')).resize(256, 256, { fit: 'contain', background: 'transparent' }));
    return layer(sharp(panorama.input, { raw: panorama.raw }).extract({ left: index * width, top: 0, width, height }).composite([
      { ...border, left: 317, top: 581 }, { ...icon, left: 44, top: 740 }
    ]));
  }));
}

async function makeLogo(instrument, locale) {
  const language = locale === 'zh-CN' ? locale : locale.split('-')[0];
  const asset = wordmarks.get(language, instruments[instrument]).asset;
  const index = ['guitar', 'bass', 'ukulele'].indexOf(instrument);
  const logo = await layer(sharp(path.join(root, 'web', asset)).extract({ left: index * 900, top: 0, width: 900, height: 550 }).resize(248));
  return { ...logo, left: 54, top: height - 64 - logo.raw.height };
}

/** Reuse one renderer per batch. screenshot is the genuine captured phone viewport (JPEG/PNG buffer or path). */
function createPosterRenderer() {
  const copyCache = new Map(), logos = new Map();
  let backgrounds, mask;
  return async function render({ scene, instrument, locale, screenshot, format = 'jpeg' }) {
    if (format !== 'jpeg' && format !== 'png') throw Error(`Unsupported poster format: ${format}`);
    const index = scenes.indexOf(scene);
    if (index < 0 || !Object.hasOwn(instruments, instrument)) throw Error(`Unknown poster ${instrument}/${scene}`);
    const copy = await memoize(copyCache, instrument + '/' + locale, () => loadCopy(instrument, locale));
    backgrounds ??= makeBackgrounds();
    mask ??= layer(sharp(roundedClip));
    const screen = sharp(screenshot).resize(screenWidth, screenHeight, {
      fit: 'contain', position: scene === '06-tuner' ? 'centre' : 'north', background: scene === '06-tuner' ? '#0b1020' : '#05091c'
    });
    const [base, screenshotLayer, labels, logo] = await Promise.all([
      backgrounds.then(all => all[index]),
      mask.then(clip => layer(screen.ensureAlpha().composite([{ ...clip, blend: 'dest-in' }]))),
      lettering(copy[index], locale),
      index === 0 ? memoize(logos, instrument + '/' + locale, () => makeLogo(instrument, locale)) : null
    ]);
    const overlays = [...labels, { ...screenshotLayer, left: 340, top: 604 }];
    if (logo) overlays.push(logo);
    const composite = sharp(base.input, { raw: base.raw }).composite(overlays).removeAlpha();
    return format === 'png' ? composite.png({ compressionLevel: 2 }).toBuffer() : composite.jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer();
  };
}

module.exports = { createPosterRenderer, loadCopy };
