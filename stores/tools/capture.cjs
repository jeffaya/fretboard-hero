/* Capture the real local app. Shared workers are also used for bulk store generation. */
const fs = require('node:fs/promises');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createCaptureWorker, scenes} = require('./capture-scenes.cjs');

const variants = [
  {id: 'phone', width: 432, height: 768, dpr: 2.5, touch: true, folder: 'source/screens-phone'},
  {id: 'tablet-7', width: 720, height: 1280, dpr: 1.5, touch: true, folder: 'tablet-7'},
  {id: 'tablet-10', width: 1600, height: 900, dpr: 1.6, touch: true, folder: 'tablet-10'},
  {id: 'desktop', width: 1920, height: 1080, dpr: 1, touch: false, folder: 'desktop'},
  {id: 'android-xr-console', width: 1600, height: 900, dpr: 1.6, touch: false, folder: 'android-xr'}
];

async function main() {
  const {chromium} = require('playwright');
  const {startCaptureServer} = require('./fast-server.cjs');
  const {out, language, locale, instrument} = require('./listing.cjs');
  const jpeg = instrument === 'guitar' && !['en-US', 'fr-FR'].includes(locale);
  const evidence = {
    sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: __dirname, encoding: 'utf8'}).trim(),
    locale, instrument, capture: 'Chromium rendering of local web source; viewport emulation',
    access: 'Local capture-only unlocked configuration', audio: 'Synthetic input processed by the real microphone detector'
  };
  const selected = variants.filter(v => !process.env.STORE_DEVICE || v.id === process.env.STORE_DEVICE);
  if (!selected.length) throw new Error('Unknown STORE_DEVICE: ' + process.env.STORE_DEVICE);
  const server = await startCaptureServer();
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']
    });
    for (const variant of selected) {
      console.log('Capturing ' + variant.id);
      const worker = await createCaptureWorker(browser, {baseURL: server.baseURL, variant, locale, language, instrument});
      try {
        const outputs = [], folder = path.join(out, variant.folder);
        const size = Math.round(variant.width * variant.dpr) + 'x' + Math.round(variant.height * variant.dpr);
        await fs.mkdir(folder, {recursive: true});
        // Preserve the existing eight-panel upload order. Home is available through the bulk renderer.
        for (const id of Object.keys(scenes).filter(id => id !== '00-home')) {
          const {bytes, evidence: scene} = await worker.captureScene(id, {format: jpeg ? 'jpeg' : 'png'});
          const file = path.join(folder, id + '-' + size + (jpeg ? '.jpg' : '.png'));
          await fs.writeFile(file + '.tmp', bytes);
          await fs.rename(file + '.tmp', file);
          outputs.push({...scene, file: path.relative(out, file).split(path.sep).join('/'), sizeBytes: bytes.length});
        }
        await fs.mkdir(path.join(out, 'source'), {recursive: true});
        const report = {...evidence, variants: [{...variant, outputs, errors: []}]};
        await fs.writeFile(path.join(out, 'source', 'capture-' + variant.id + '.json'), JSON.stringify(report, null, 2) + '\n');
      } finally {
        await worker.close();
      }
    }
  } finally {
    try { await browser?.close(); } finally { await server.close(); }
  }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = {createCaptureWorker, scenes, variants};
