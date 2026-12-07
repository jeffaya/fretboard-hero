const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { selection, shotsFor } = require('../bulk.cjs');
const { scenes } = require('../capture.cjs');
const { plan, selectBatch } = require('./ci-plan.cjs');
const { assemble } = require('./ci-archive.cjs');

test('reassembles split locales, requires every selected image in its canonical slot, and rejects duplicate groups', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fh-gallery-archive-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const options = selection([], {}), matrix = plan(options), commit = 'test-commit', tracked = new Set();
  const combine = () => assemble({ directory, options, matrix, commit, tracked });
  const shards = matrix.include.map(job => {
    const groups = selectBatch(options, job).listings.flatMap(({ instrument, locale }) => options.devices.map(device => ({
      instrument, locale, device: device.id, frames: Object.keys(scenes).map(scene => {
        const [shot] = shotsFor('stores/google-play/' + instrument + '/' + locale, scene, [device], tracked);
        const target = path.join(directory, shot.file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, 'image');
        return { scene, file: shot.file };
      }),
    })));
    const filename = path.join(directory, 'batch-' + job.id + '.json');
    const manifest = { commit, groups, seconds: 10 };
    fs.writeFileSync(filename, JSON.stringify(manifest));
    return { filename, manifest };
  });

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
  const expectedSlots = [...locales].flatMap(locale => ['phone', 'tablet-7', 'tablet-10'].map(device => ({ locale, device })));
  for (const job of publishMatrix.include) {
    assert.equal(job.provider, 'google-play');
    assert.equal(job.slots.length, 42);
    assert.deepEqual(new Set(job.slots), new Set(expectedSlots));
  }
  assert.equal(fs.readdirSync(directory).filter(name => name.startsWith('manifest-')).length, 14);
  const english = JSON.parse(fs.readFileSync(path.join(directory, 'manifest-en-US.json')));
  assert.equal(english.listings, 3);
  assert.equal(english.storeImages, 72);
  assert.equal(english.homeImages, 9);
  assert.equal(Object.keys(english.batchSeconds).length, 3);
  assert(!fs.existsSync(filename));
});
