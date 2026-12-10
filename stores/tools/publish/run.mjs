import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverInventory, isUploadFile } from './inventory.mjs';
import jobHelpers from './jobs.cjs';

export const { jobsFor } = jobHelpers;
const { playUploadDevices } = jobHelpers;

const root = fileURLToPath(new URL('../../../', import.meta.url));

export function changedDirectories(files) {
  const directories = new Set();
  for (const file of files) {
    const [stores, store, instrument, locale, folder, name, ...extra] = file.split('/');
    if (stores !== 'stores' || !['guitar', 'bass', 'ukulele'].includes(instrument) || !locale || !name || extra.length) continue;
    const device = folder === 'icon' ? 'feature-graphic' : folder;
    const devices = store === 'google-play' ? playUploadDevices
      : store === 'apple-app-store' ? ['iphone', 'ipad'] : [];
    if (!devices.includes(device) || !isUploadFile({device}, name)) continue;
    directories.add(path.posix.dirname(file));
  }
  return directories;
}

function changesFromPush(env) {
  if (env.GITHUB_EVENT_NAME !== 'push') return;
  if (![env.PUSH_BASE, env.GITHUB_SHA].every(value => /^[0-9a-f]{40}$/.test(value) && !/^0+$/.test(value))) {
    throw Error('Cannot identify both commits for this push. Run the store image workflow manually to reconcile.');
  }
  const diff = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', env.PUSH_BASE, env.GITHUB_SHA,
    '--', 'stores/google-play', 'stores/apple-app-store'], {cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024});
  return changedDirectories(diff.split('\0'));
}

function output(env, key, value) {
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, key + '=' + value + '\n');
}

function report(env, message) {
  console.log(message);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, message + '\n');
}

async function plan(env, changes) {
  const dirKey = dir => path.relative(root, dir).split(path.sep).join('/');
  const visited = new Set();
  const includeGroup = changes && (group => {
    const key = dirKey(group.directory);
    if (!changes.has(key)) return false;
    visited.add(key);
    return true;
  });
  const {groups, skipped} = await discoverInventory({
    provider: env.STORE_PROVIDER || 'all', instrument: env.STORE_INSTRUMENT || 'all',
    locale: env.STORE_LOCALE || 'all', includeGroup
  });
  if (changes) {
    const unknown = [...changes.keys()].filter(dir => !visited.has(dir));
    if (unknown.length) throw Error('Unrecognized listing folders: ' + unknown.join(', '));
    for (const group of skipped) report(env, 'Empty gallery left in place: ' + dirKey(group.directory));
  } else if (!groups.length) {
    throw Error('No prepared store images for this selection. Add final screenshots to the provider listing folders.');
  }

  const jobs = jobsFor(groups);
  output(env, 'ready', jobs.length > 0);
  output(env, 'matrix', JSON.stringify({include: jobs}));
  for (const [key, provider] of [['google', 'google-play'], ['apple', 'app-store']]) {
    const include = jobs.filter(job => job.provider === provider);
    output(env, key + '_ready', include.length > 0);
    output(env, key + '_matrix', JSON.stringify({include}));
  }
  report(env, '### Store image selection\n');
  for (const group of groups) report(env, '- ' + [group.provider, group.instrument, group.locale, group.device].join(' / ') + ': ' + group.files.length + ' images');
  if (!groups.length) report(env, 'No image uploads selected.');
}

export async function generatedGroups(selection, assetRoot, commit = process.env.GITHUB_SHA) {
  if (!assetRoot || !path.isAbsolute(assetRoot)) throw Error('Expected the downloaded Google Play gallery directory.');
  if (selection.provider !== 'google-play' || !['guitar', 'bass', 'ukulele'].includes(selection.instrument) ||
      !Array.isArray(selection.slots) || !selection.slots.length ||
      selection.slots.some(slot => !playUploadDevices.includes(slot.device))) {
    throw Error('Expected generated Google Play image slots for one instrument.');
  }
  const keys = new Set(selection.slots.map(slot => slot.locale + '/' + slot.device));
  const { groups } = await discoverInventory({
    root: assetRoot, provider: 'google-play', instrument: selection.instrument,
    includeGroup: group => keys.has(group.locale + '/' + group.device)
  });
  if (groups.length !== selection.slots.length) throw Error('Missing or duplicate generated image group.');
  const manifests = new Map();
  for (const group of groups) {
    if (!manifests.has(group.locale)) {
      const filename = path.join(assetRoot, 'manifest-' + group.locale + '.json');
      const manifest = JSON.parse(await readFile(filename, 'utf8'));
      if (commit && manifest.commit !== commit) throw Error('Generated images belong to another commit.');
      manifests.set(group.locale, manifest.groups);
    }
    const entries = manifests.get(group.locale).filter(item =>
      item.instrument === group.instrument && item.locale === group.locale && item.device === group.device);
    if (entries.length !== 1) throw Error('Missing or duplicate generated manifest entry: ' + group.directory);
    const [entry] = entries;
    const files = group.files.map(file => path.relative(assetRoot, file.path).split(path.sep).join('/'));
    if (group.device === 'feature-graphic') {
      const frame = entry.frames?.[0];
      if (entry.frames?.length !== 1 || frame?.scene !== 'feature-graphic' ||
          frame.file !== files[0] || frame.sha256 !== group.files[0].sha256) {
        throw Error('Generated feature graphic differs from its manifest: ' + group.directory);
      }
    } else if (files.length !== 8 || entry.frames?.length !== files.length + 1 || entry.frames[0].scene !== '00-home' ||
        !files.every((file, index) => entry.frames[index + 1].file === file)) {
      throw Error('Generated screenshot gallery differs from its manifest: ' + group.directory);
    }
  }
  return groups;
}

async function publish(env) {
  if (env.GITHUB_REF !== 'refs/heads/main') throw Error('Store publication requires the main branch.');
  const selection = JSON.parse(env.STORE_SELECTION);
  const keys = new Set(selection.slots.map(({locale, device}) => locale + '/' + device));
  if (!keys.size || !['app-store', 'google-play'].includes(selection.provider)) throw Error('Missing publication scope.');
  const {groups, skipped} = env.STORE_ASSET_ROOT
    ? {groups: await generatedGroups(selection, env.STORE_ASSET_ROOT, env.GITHUB_SHA), skipped: []}
    : await discoverInventory({
      provider: selection.provider, instrument: selection.instrument,
      includeGroup: ({locale, device}) => keys.has(locale + '/' + device)
    });
  // A queued run checks out current main. A subsequently removed gallery must never clear the store.
  for (const group of skipped) report(env, 'Empty gallery left in place: ' + group.locale + '/' + group.device);
  if (!groups.length) return;
  const appIds = new Set(groups.map(group => group.appId));
  if (appIds.size !== 1) throw Error('Expected exactly one app for this publication job.');
  const [appId] = appIds;
  if (selection.provider === 'google-play') {
    const {publishGoogle} = await import('./google.mjs');
    const result = await publishGoogle({packageName: appId, groups});
    report(env, appId + ': ' + result.changed + ' changed galleries, ' + result.unchanged + ' already current on Google Play.');
  } else {
    const {publishApple} = await import('./apple.mjs');
    await publishApple({bundleId: appId, groups});
    report(env, appId + ': synchronized ' + groups.length + ' screenshot groups on the editable iOS version.');
  }
}

async function main(command, env) {
  if (command === 'publish') return publish(env);
  const changes = changesFromPush(env);
  if (command === 'detect') return output(env, 'needed', changes === undefined || changes.size > 0);
  if (command === 'plan') return plan(env, changes);
  throw Error('Expected detect, plan, or publish.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main(process.argv[2], process.env).catch(error => { console.error(error.message); process.exitCode = 1; });
}
