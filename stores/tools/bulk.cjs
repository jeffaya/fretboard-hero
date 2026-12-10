const os = require('node:os');
const fs = require('node:fs/promises');
const path = require('node:path');
const {parseArgs} = require('node:util');
const {execFileSync} = require('node:child_process');
const {performance} = require('node:perf_hooks');
const {selectListings} = require('./listings.cjs');

const root = path.resolve(__dirname, '../..');
// The poster master displays its 9:16 capture at 672 × 1195; render the insert at native density.
const {createCaptureWorker, variants: legacyVariants, scenes} = require('./capture.cjs');
const variants = Object.fromEntries(legacyVariants
  .filter(v => ['phone','tablet-7','tablet-10','desktop'].includes(v.id))
  .map(v => [v.id, v.id === 'phone' ? {...v, dpr:1.5625} : v]));
const feature = 'feature-graphic';
variants[feature] = {id:feature};
const sceneIdsFor = device => device === feature ? [feature] : Object.keys(scenes);
const dimensions = v => Math.round(v.width * v.dpr) + 'x' + Math.round(v.height * v.dpr);

function imageCounts(groups) {
  let storeImages = 0, homeImages = 0;
  for (const group of groups) {
    for (const frame of group.frames) {
      if (frame.scene === '00-home') homeImages++;
      else storeImages++;
    }
  }
  return {storeImages, homeImages};
}

function selection(args, env = process.env) {
  const {values} = parseArgs({args, options:{
    instrument:{type:'string', default:env.STORE_INSTRUMENT || 'all'},
    locale:{type:'string', default:env.STORE_LOCALE || 'all'},
    device:{type:'string', default:env.STORE_DEVICE || 'all'},
    workers:{type:'string', default:String(Math.min(8, Math.max(1, os.availableParallelism() - 1)))},
    output:{type:'string', default:path.join(root, 'dist', 'store-captures')},
    plan:{type:'boolean', default:false}
  }});
  const listings = selectListings(values.instrument, values.locale);
  const devices = values.device === 'all' ? Object.values(variants) : [variants[values.device]];
  if (devices.some(device => !device || !Object.values(variants).includes(device))) throw Error('Unknown capture device: ' + values.device);
  const workers = Number(values.workers);
  if (!Number.isInteger(workers) || workers < 1 || workers > 32) throw Error('--workers must be an integer from 1 to 32.');
  return {listings, devices, workers, output:path.resolve(values.output), plan:values.plan};
}

async function runQueue(jobs, count, work) {
  let next = 0;
  let failure;
  const results = new Array(jobs.length);
  async function consume() {
    while (!failure && next < jobs.length) {
      const index = next++;
      try { results[index] = await work(jobs[index]); }
      catch (error) { failure ??= error; }
    }
  }
  await Promise.all(Array.from({length:Math.min(count, jobs.length)}, consume));
  if (failure) throw failure;
  return results;
}

function shotsFor(prefix, scene, devices, tracked) {
  return devices.filter(v => sceneIdsFor(v.id).includes(scene)).map(variant => {
    if (variant.id === feature) {
      return {variant, format:'png', file:path.posix.join(prefix, 'icon/feature-graphic-1024x500.png')};
    }
    const phone = variant.id === 'phone';
    const home = scene === '00-home';
    const size = phone ? '1080x1920' : dimensions(variant);
    const stem = path.posix.join(prefix, variant.id, scene + '-' + size);
    // Keep the existing file extension when overlaying a gallery on a tracked listing.
    const format = !home && tracked.has(stem + '.png') ? 'png' : 'jpeg';
    const file = home ? path.posix.join(prefix, 'source/home', variant.id + '-' + size + '.jpg')
      : stem + (format === 'png' ? '.png' : '.jpg');
    return {variant, format, file, quality:90, scale:home && phone ? 1.6 : 1};
  });
}

async function captureScreenshots(listing, prefix, devices, {browser,baseURL,stage,tracked,render}) {
  const groups = devices.map(variant => ({instrument:listing.instrument, locale:listing.locale, device:variant.id, frames:[]}));
  for (const variant of devices) await fs.mkdir(path.join(stage, prefix, variant.id), {recursive:true});
  await fs.mkdir(path.join(stage, prefix, 'source/home'), {recursive:true});
  const worker = await createCaptureWorker(browser, {...listing, variant:devices[0], baseURL});
  let scene, finishing = Promise.resolve();
  try {
    for (scene of Object.keys(scenes)) {
      const currentScene = scene;
      const home = currentScene === '00-home';
      const shots = shotsFor(prefix,currentScene,devices,tracked);
      // Keep at most one scene of pending disk writes/compositing per browser worker.
      const [capture] = await Promise.all([worker.captureScene(currentScene,{shots}), finishing]);
      finishing = Promise.all(shots.map(async (shot,index) => {
        const evidence = capture.evidenceByShot?.[index] ?? capture.evidence;
        const screenshot = capture.images[index];
        const image = !home && shot.variant.id === 'phone' ? await render({scene:currentScene, instrument:listing.instrument,
          locale:listing.locale, screenshot, format:shot.format}) : screenshot;
        await fs.writeFile(path.join(stage,shot.file),image);
        groups[index].frames.push({scene:currentScene, file:shot.file, url:evidence.url, screen:evidence.screen});
      }));
    }
    await finishing;
    return groups;
  } catch (error) {
    throw Error([listing.instrument,listing.locale,scene].filter(Boolean).join('/') + ': ' + error.message, {cause:error});
  } finally {
    await Promise.allSettled([finishing, worker.close()]);
  }
}

async function captureFeature(listing, prefix, {browser,baseURL,stage,devices}) {
  const {renderFeatureGraphic} = require('./bulk/feature-graphic.cjs');
  const {discoverInventory} = await import('./publish/inventory.mjs');
  const [{file}] = shotsFor(prefix, feature, devices);
  // The banner composes the live home menu in an isolated page so it cannot alter any gallery.
  const worker = await createCaptureWorker(browser, {...listing, variant:variants.desktop, baseURL});
  try {
    const {bytes, evidence} = await worker.captureScene('00-home', {
      renderHome: page => renderFeatureGraphic({page, listing})
    });
    const destination = path.join(stage, file);
    await fs.mkdir(path.dirname(destination), {recursive:true});
    await fs.writeFile(destination, bytes);
    // Run the same full PNG decode and dimension checks even for preview-only runs.
    const {groups} = await discoverInventory({root:stage, provider:'google-play', instrument:listing.instrument,
      locale:listing.locale, device:feature});
    const {sha256} = groups[0].files[0];
    return {instrument:listing.instrument, locale:listing.locale, device:feature,
      frames:[{scene:feature, file, url:evidence.url, screen:evidence.screen, sha256}]};
  } catch (error) {
    throw Error([listing.instrument,listing.locale,feature].join('/') + ': ' + error.message, {cause:error});
  } finally {
    await worker.close();
  }
}

async function captureListing(listing, settings) {
  const start = performance.now();
  const prefix = path.posix.join('stores/google-play', listing.instrument, listing.locale);
  const screens = settings.devices.filter(device => device.id !== feature);
  const groups = screens.length ? await captureScreenshots(listing, prefix, screens, settings) : [];
  if (settings.devices.some(device => device.id === feature)) groups.push(await captureFeature(listing, prefix, settings));
  const seconds = Math.round((performance.now() - start) / 100) / 10;
  const {storeImages, homeImages} = imageCounts(groups);
  console.log(listing.instrument + '/' + listing.locale + ': ' + (storeImages + homeImages) + ' images in ' + seconds + 's');
  return groups;
}

async function captureBatch(options) {
  const started = performance.now();
  const {chromium} = require('playwright');
  const {startCaptureServer} = require('./fast-server.cjs');
  const hasPhone = options.devices.some(device => device.id === 'phone');
  const render = hasPhone ? await require('./bulk/render.cjs').createPosterRenderer() : null;
  await fs.mkdir(options.output, {recursive:true});
  const stage = await fs.mkdtemp(path.join(options.output, '.pending-'));
  const destination = path.join(options.output, path.basename(stage).replace('.pending-', 'run-'));
  const tracked = new Set(execFileSync('git', ['ls-files','-z','--','stores/google-play'], {cwd:root,encoding:'utf8',maxBuffer:8 * 1024 * 1024}).split('\0'));
  const commit = execFileSync('git', ['rev-parse','HEAD'], {cwd:root,encoding:'utf8'}).trim();
  let browser, server;
  try {
    server = await startCaptureServer();
    browser = await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
      args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
    const settings = {browser, baseURL:server.baseURL, stage, tracked, devices:options.devices, render};
    const listings = await runQueue(options.listings, options.workers, async listing => {
      try { return await captureListing(listing, settings); }
      catch (error) {
        if (!/Timeout|Target .*closed|microphone input was not detected/i.test(error.message)) throw error;
        console.warn('Retrying one listing in a fresh browser context:', error.message);
        return captureListing(listing, settings);
      }
    });
    const groups = listings.flat();
    await browser.close(); browser = null;
    await server.close(); server = null;
    const seconds = Math.round((performance.now() - started) / 10) / 100;
    const manifest = {commit, seconds, listings:options.listings.length, ...imageCounts(groups), groups};
    await fs.writeFile(path.join(stage,'manifest.json'), JSON.stringify(manifest,null,2) + '\n');
    await fs.rename(stage, destination);
    console.log(manifest.storeImages + ' store images + ' + manifest.homeImages + ' home captures in ' + seconds + 's: ' + destination);
    if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, 'directory=' + destination + '\n');
    return {destination, manifest};
  } finally {
    try { if (browser) await browser.close(); } finally {
      try { if (server) await server.close(); } finally { await fs.rm(stage, {recursive:true, force:true}); }
    }
  }
}

async function main() {
  const options = selection(process.argv.slice(2));
  if (!options.plan) return captureBatch(options);
  const locales = [...new Set(options.listings.map(listing => listing.locale))];
  const matrix = JSON.stringify({locale:locales});
  console.log(matrix);
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, 'matrix=' + matrix + '\n');
}
if (require.main === module) main().catch(error => {console.error(error); process.exitCode=1;});
module.exports = {selection, sceneIdsFor, shotsFor, imageCounts, runQueue, captureBatch};
