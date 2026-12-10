const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { selection, shotsFor, sceneIdsFor } = require('../bulk.cjs');
const { plan, selectBatch } = require('./ci-plan.cjs');
const { assemble } = require('./ci-archive.cjs');

function archiveFixture(t, args = []) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fh-gallery-archive-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const options = selection(args, {}), matrix = plan(options), commit = 'test-commit', tracked = new Set();
  const combine = () => assemble({ directory, options, matrix, commit, tracked });
  const shards = matrix.include.map(job => {
    const groups = selectBatch(options, job).listings.flatMap(({ instrument, locale }) => options.devices.map(device => ({
      instrument, locale, device: device.id, frames: sceneIdsFor(device.id).map(scene => {
        const [shot] = shotsFor('stores/google-play/' + instrument + '/' + locale, scene, [device], tracked);
        const target = path.join(directory, shot.file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, 'image');
        if (scene === 'feature-graphic') return { scene, file: shot.file, sha256: createHash('sha256').update('image').digest('hex') };
        return { scene, file: shot.file };
      }),
    })));
    const filename = path.join(directory, 'batch-' + job.id + '.json');
    const manifest = { commit, groups, seconds: 10 };
    fs.writeFileSync(filename, JSON.stringify(manifest));
    return { filename, manifest };
  });

  return { directory, options, combine, shards };
}

test('reassembles split locales, requires every selected image in its canonical slot, and rejects duplicate groups', t => {
  const { directory, options, combine, shards } = archiveFixture(t);
  const { filename, manifest } = shards[0];
  const groups = manifest.groups;
  fs.writeFileSync(filename, JSON.stringify({ ...manifest, groups: [...groups, groups[0]] }));
  assert.throws(combine, /Duplicate or unexpected/);
  fs.writeFileSync(filename, JSON.stringify({ ...manifest, groups: groups.slice(1) }));
  assert.throws(combine, /Missing galleries/);
  const home = groups[0].frames[0];
  const originalPath = home.file;
  home.file = '../other.jpg';
  fs.writeFileSync(filename, JSON.stringify(manifest));
  assert.throws(combine, /Unexpected capture path/);
  home.file = originalPath;
  fs.writeFileSync(filename, JSON.stringify(manifest));
  fs.writeFileSync(path.join(directory, originalPath), '');
  assert.throws(combine, /Missing capture/);
  fs.writeFileSync(path.join(directory, originalPath), 'image');

  const publishMatrix = combine();
  assert.deepEqual(publishMatrix.include.map(job => job.instrument).sort(), ['bass', 'guitar', 'ukulele']);
  const locales = new Set(options.listings.map(listing => listing.locale));
  const expectedSlots = [...locales].flatMap(locale => ['phone', 'tablet-7', 'tablet-10', 'feature-graphic'].map(device => ({ locale, device })));
  for (const job of publishMatrix.include) {
    assert.equal(job.provider, 'google-play');
    assert.equal(job.slots.length, 56);
    assert.deepEqual(new Set(job.slots), new Set(expectedSlots));
  }
  assert.equal(fs.readdirSync(directory).filter(name => name.startsWith('manifest-')).length, 14);
  const english = JSON.parse(fs.readFileSync(path.join(directory, 'manifest-en-US.json')));
  assert.equal(english.listings, 3);
  assert.equal(english.storeImages, 99);
  assert.equal(english.homeImages, 12);
  assert.equal(Object.keys(english.batchSeconds).length, 3);
  assert(!fs.existsSync(filename));
});

test('desktop-only captures are archived without creating any Play publication jobs', t => {
  const { directory, combine } = archiveFixture(t, ['--instrument', 'bass', '--locale', 'ar', '--device', 'desktop']);
  assert.deepEqual(combine(), { include: [] });
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest-ar.json')));
  assert.equal(manifest.storeImages, 8);
  assert.equal(manifest.homeImages, 1);
  assert.equal(manifest.groups[0].device, 'desktop');
});

test('a localized feature graphic is one checked image with no extra home capture', t => {
  const { directory, combine } = archiveFixture(t, ['--instrument', 'ukulele', '--locale', 'ja', '--device', 'feature-graphic']);
  const banner = path.join(directory, 'stores/google-play/ukulele/ja-JP/icon/feature-graphic-1024x500.png');
  fs.writeFileSync(banner, 'different locale');
  assert.throws(combine, /checksum mismatch/);
  fs.writeFileSync(banner, 'image');
  assert.deepEqual(combine().include, [
    { provider: 'google-play', instrument: 'ukulele', slots: [{ locale: 'ja-JP', device: 'feature-graphic' }] }
  ]);
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest-ja-JP.json')));
  assert.equal(manifest.storeImages, 1);
  assert.equal(manifest.homeImages, 0);
  assert.equal(manifest.groups[0].frames.length, 1);
});
