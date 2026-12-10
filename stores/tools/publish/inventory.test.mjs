import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { discoverInventory, isUploadFile } from './inventory.mjs';
import { generatedGroups } from './run.mjs';

const sharp = createRequire(import.meta.url)('sharp');
async function rootFor(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'store-images-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  return root;
}
async function images(root, folder, names, width, height, channels = 3) {
  const directory = path.join(root, 'stores', folder);
  await mkdir(directory, {recursive: true});
  for (const [index, name] of names.entries()) {
    const image = sharp({create: {width, height, channels, background: {r: 70, g: 60, b: index, alpha: 1}}});
    const data = /\.jpe?g$/i.test(name) ? await image.jpeg().toBuffer() : await image.png().toBuffer();
    await writeFile(path.join(directory, name), data);
  }
  return directory;
}
const play = {provider: 'google-play', instrument: 'guitar', locale: 'fr-FR'};
const apple = {provider: 'app-store', instrument: 'bass-4', locale: 'ja-JP'};

test('a generated Play publication consumes the requested artifact slots and checks their manifest before upload', async t => {
  const root = await rootFor(t);
  const folder = 'google-play/guitar/fr-FR/phone';
  const names = Array.from({length: 8}, (_, i) => '0' + (i + 1) + '-screen.jpg');
  const dir = await images(root, folder, names, 576, 1024);
  await images(root, 'google-play/guitar/fr-FR/icon', ['feature-graphic-1024x500.png'], 1024, 500);
  const selection = {provider: 'google-play', instrument: 'guitar', slots: [{locale: 'fr-FR', device: 'phone'}]};
  const frames = [{scene: '00-home'}, ...names.map(name => ({file: 'stores/' + folder + '/' + name}))];
  const group = {instrument: 'guitar', locale: 'fr-FR', device: 'phone', frames};
  await writeFile(path.join(root, 'manifest-fr-FR.json'), JSON.stringify({commit: 'abc', groups: [group]}));
  const [result] = await generatedGroups(selection, root, 'abc');
  assert.equal(result.directory, dir);
  assert.deepEqual(result.files.map(file => file.name), names);
  await assert.rejects(generatedGroups(selection, root, 'newer'), /another commit/);
  await assert.rejects(generatedGroups({...selection, slots: [...selection.slots, {locale: 'fr-FR', device: 'tablet-7'}]}, root, 'abc'), /Missing/);
  await assert.rejects(generatedGroups({...selection, slots: [{locale: 'fr-FR', device: 'feature-graphic'}]}, root, 'abc'), /manifest entry/);
  await assert.rejects(generatedGroups({...selection, slots: [{locale: 'fr-FR', device: 'desktop'}]}, root, 'abc'), /image slots/);
  await assert.rejects(generatedGroups({...selection, provider: 'app-store'}, root, 'abc'), /Google Play/);
  await rm(path.join(dir, names[0]));
  await assert.rejects(generatedGroups(selection, root, 'abc'), /differs from its manifest/);
});

test('publishes only the selected localized feature graphic with the exact manifest path, hash and dimensions', async t => {
  const root = await rootFor(t);
  const folder = 'google-play/bass/ja-JP/icon';
  const name = 'feature-graphic-1024x500.png';
  const dir = await images(root, folder, [name], 1024, 500);
  const file = 'stores/' + folder + '/' + name;
  const sha256 = createHash('sha256').update(await readFile(path.join(dir, name))).digest('hex');
  const slot = {locale: 'ja-JP', device: 'feature-graphic'};
  const selection = {provider: 'google-play', instrument: 'bass', slots: [slot]};
  const frame = {scene: 'feature-graphic', file, sha256};
  const group = {instrument: 'bass', ...slot, frames: [frame]};
  const write = groups => writeFile(path.join(root, 'manifest-ja-JP.json'), JSON.stringify({commit: 'abc', groups}));
  const generated = () => generatedGroups(selection, root, 'abc');
  await write([group]);
  const result = await generated();
  assert.equal(result.length, 1);
  assert.equal(result[0].appId, 'com.bass.fretboardhero');
  assert.equal(result[0].type, 'featureGraphic');
  assert.deepEqual(result[0].files.map(image => image.sha256), [sha256]);
  await write([group, group]);
  await assert.rejects(generated(), /duplicate generated manifest entry/);
  for (const frames of [[frame, frame], [{...frame, file: file.replace('/bass/', '/guitar/')}],
    [{...frame, scene: '00-home'}], [{...frame, sha256: 'wrong hash'}]]) {
    await write([{...group, frames}]);
    await assert.rejects(generated(), /feature graphic differs from its manifest/);
  }
  await write([group]);
  await images(root, folder, [name], 1024, 500, 4);
  await assert.rejects(generated(), /alpha channel/);
  await images(root, folder, [name], 1024, 499);
  await assert.rejects(generated(), /Expected 1024x500/);
  await rm(path.join(dir, name));
  await assert.rejects(generated(), /Missing/);
});

test('captures only supported destination sets, in numeric carousel order, from source bytes', async t => {
  const root = await rootFor(t);
  const base = 'google-play/guitar/fr-FR/';
  const folder = await images(root, base + 'phone', ['10-circle.jpg', '2-map.png'], 576, 1024);
  await images(root, base + 'icon', ['feature-graphic-1024x500.png'], 1024, 500);
  await writeFile(path.join(root, 'stores', base, 'icon', 'app-icon-512x512.png'), 'ignored');
  for (const group of ['android-xr', 'desktop', 'source/screens-phone']) await images(root, base + group, ['draft.png'], 1, 1);
  const {groups} = await discoverInventory({root, ...play, locale: 'fr'});
  assert.deepEqual(groups.map(g => g.type), ['phoneScreenshots', 'featureGraphic']);
  const [phone, graphic] = groups;
  assert.equal(phone.appId, 'com.guitar.fretboardhero');
  assert.equal(phone.sourceLocale, 'fr-FR');
  assert.equal(phone.directory, folder);
  assert.deepEqual(phone.files.map(f => f.name), ['2-map.png', '10-circle.jpg']);
  const [png, jpg] = phone.files;
  assert.deepEqual([png.width, png.height, png.mimeType, jpg.mimeType], [576, 1024, 'image/png', 'image/jpeg']);
  assert.match(png.sha256, /^[a-f0-9]{64}$/);
  assert.match(jpg.md5, /^[a-f0-9]{32}$/);
  assert.equal(graphic.files.length, 1);
  assert(!isUploadFile(graphic, 'app-icon-512x512.png'));
  assert(!isUploadFile(phone, 'README.md'));
  assert(isUploadFile(phone, 'new-format.webp'));
});

test('Apple slots use native directory and locale, reject Android image dimensions and alpha', async t => {
  const root = await rootFor(t);
  await images(root, 'google-play/bass/ja-JP/phone', ['01-map.png', '02-quiz.png'], 576, 1024);
  await assert.rejects(discoverInventory({root, ...apple}), /No prepared images/);
  const folder = 'apple-app-store/bass/ja/iphone';
  await images(root, folder, ['01-map.png'], 2868, 1320);
  const {groups, skipped} = await discoverInventory({root, ...apple});
  assert.equal(groups[0].appId, 'com.bass.fretboardhero');
  assert.equal(groups[0].locale, 'ja');
  assert.equal(groups[0].device, 'iphone');
  assert.equal(skipped[0].device, 'ipad');
  await images(root, folder, ['01-map.png'], 576, 1024);
  await assert.rejects(discoverInventory({root, ...apple}), /Unsupported screenshot dimensions/);
  await images(root, folder, ['01-map.png'], 1320, 2868, 4);
  await assert.rejects(discoverInventory({root, ...apple}), /alpha channel/);
});

test('native JPEG and PNG may share one placement in either orientation, but not distinct device resolutions', async t => {
  const root = await rootFor(t);
  const folder = 'apple-app-store/bass/ja/ipad';
  await images(root, folder, ['01-map.jpg'], 2064, 2752);
  await images(root, folder, ['02-quiz.png'], 2752, 2064);
  const {groups} = await discoverInventory({root, ...apple, device: 'ipad'});
  assert.deepEqual(groups[0].files.map(f => f.mimeType), ['image/jpeg', 'image/png']);
  await images(root, folder, ['03-circle.png'], 2048, 2732);
  await assert.rejects(discoverInventory({root, ...apple}), /one device resolution/);
});

test('all app locales resolve to their provider codes and absent sets are never scheduled', async t => {
  const root = await rootFor(t);
  const all = await discoverInventory({root, provider: 'app-store', instrument: 'ukulele', device: 'iphone'});
  assert.equal(all.groups.length, 0);
  assert.deepEqual(all.skipped.map(s => s.locale).sort(), ['ar-SA','bn-BD','de-DE','en-US','es-ES','fr-FR','hi','id','it','ja','ko','pt-BR','ru','zh-Hans'].sort());
  for (const selection of [{device: 'desktop'}, {locale: '../fr-FR'}, {instrument: 'x'}, {provider: 'store'}]) {
    await assert.rejects(discoverInventory({root, ...selection}), /Unknown|Unsupported/);
  }
});

test('a malformed or incomplete selected group fails before any upload', async t => {
  const root = await rootFor(t);
  const folder = await images(root, 'google-play/guitar/fr-FR/phone', ['01-map.png'], 576, 1024);
  const read = () => discoverInventory({root, ...play});
  await assert.rejects(read(), /expected 2–8/);
  await writeFile(path.join(folder, 'draft.webp'), 'unapproved draft');
  await assert.rejects(read(), /ordered screenshot filename/);
  await rm(path.join(folder, 'draft.webp'));
  await writeFile(path.join(folder, '01-extra.jpg'), 'duplicate index');
  await assert.rejects(read(), /Duplicate screenshot/);
  await rm(path.join(folder, '01-extra.jpg'));
  await writeFile(path.join(folder, '02-extra.jpg'), 'corrupt bytes');
  await assert.rejects(read(), /Invalid store asset/);
  const filtered = await discoverInventory({root, ...play, includeGroup: g => g.device === 'tablet-7'});
  assert.deepEqual(filtered.groups, []);
  assert.equal(filtered.skipped[0].type, 'sevenInchScreenshots');
});
