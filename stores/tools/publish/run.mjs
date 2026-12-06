import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverInventory, isUploadFile } from './inventory.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));

export function changedDirectories(files) {
  const directories = new Set();
  for (const file of files) {
    const [stores, store, instrument, locale, folder, name, ...extra] = file.split('/');
    if (stores !== 'stores' || !['guitar', 'bass', 'ukulele'].includes(instrument) || !locale || !name || extra.length) continue;
    const device = folder === 'icon' ? 'feature-graphic' : folder;
    const devices = store === 'google-play' ? ['phone', 'tablet-7', 'tablet-10', 'feature-graphic']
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

export function jobsFor(groups) {
  const jobs = new Map();
  for (const {provider, instrument, locale, device} of groups) {
    const environment = provider + '-' + instrument;
    if (!jobs.has(environment)) jobs.set(environment, {provider, instrument, environment, slots: []});
    jobs.get(environment).slots.push({locale, device});
  }
  return [...jobs.values()];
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
  report(env, '### Store image selection\n');
  for (const group of groups) report(env, '- ' + [group.provider, group.instrument, group.locale, group.device].join(' / ') + ': ' + group.files.length + ' images');
  if (!groups.length) report(env, 'No image uploads selected.');
}

async function publish(env) {
  if (env.GITHUB_REF !== 'refs/heads/main') throw Error('Store publication requires the main branch.');
  const selection = JSON.parse(env.STORE_SELECTION);
  const keys = new Set(selection.slots.map(({locale, device}) => locale + '/' + device));
  if (!keys.size || !['app-store', 'google-play'].includes(selection.provider)) throw Error('Missing publication scope.');
  const {groups, skipped} = await discoverInventory({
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
