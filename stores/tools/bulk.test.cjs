const test = require('node:test');
const assert = require('node:assert/strict');
const {selection,sceneIdsFor,shotsFor,imageCounts,runQueue} = require('./bulk.cjs');

test('the one-shot plan covers each locale and instrument on four devices plus one feature graphic', () => {
  const all = selection([], {});
  assert.equal(new Set(all.listings.map(x => x.instrument + '/' + x.locale)).size, 42);
  assert.deepEqual(all.devices.map(v => v.id), ['phone','tablet-7','tablet-10','desktop','feature-graphic']);
  const bn = selection(['--instrument','bass-4','--locale','bn','--device','phone','--workers','2'], {});
  assert.deepEqual(bn.listings.map(v => [v.appInstrument,v.language,v.locale]), [['bass-4','bn','bn-BD']]);
  assert.equal(bn.workers, 2);
  assert.equal(selection(['--locale','zh-CN'], {}).listings[0].language, 'zh-CN');
  for (const args of [['--locale','zz'],['--device','xr'],['--device','android-xr-console'],['--workers','0']]) {
    assert.throws(() => selection(args, {}));
  }
});
test('the queue runs bounded work in parallel and keeps gallery results in planning order', async () => {
  let active = 0, peak = 0;
  const result = await runQueue([20,5,5,1], 2, async milliseconds => {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve,milliseconds));
    active--;
    return milliseconds;
  });
  assert.equal(peak, 2);
  assert.deepEqual(result, [20,5,5,1]);
  await assert.rejects(runQueue([0,1,2], 1, async job => { assert.equal(job,0); throw Error('bad capture'); }), /bad capture/);
});

test('home is a full-size preview and exports overlay the existing phone, tablet and desktop slots', () => {
  const {devices} = selection([], {});
  const prefix = 'stores/google-play/guitar/fr-FR';
  const existing = new Set([prefix + '/phone/03-pentatonic-1080x1920.png']);
  const home = shotsFor(prefix, '00-home', devices, existing);
  assert.equal(home[0].file, prefix + '/source/home/phone-1080x1920.jpg');
  assert.equal(home[0].scale * home[0].variant.dpr * home[0].variant.width, 1080);
  const shots = shotsFor(prefix, '03-pentatonic', devices, existing);
  assert.deepEqual(shots.map(s => s.format), ['png','jpeg','jpeg','jpeg']);
  assert.equal(shots[2].file, prefix + '/tablet-10/03-pentatonic-2560x1440.jpg');
  assert.equal(shots[3].file, prefix + '/desktop/03-pentatonic-1920x1080.jpg');
  assert.equal(home[3].file, prefix + '/source/home/desktop-1920x1080.jpg');
  assert.equal(shots[3].variant.touch, false);
});

test('one canonical banner per listing is independent from numbered scenes and home previews', () => {
  const {devices, listings} = selection(['--device','feature-graphic'], {});
  assert.deepEqual(devices.map(device => device.id), ['feature-graphic']);
  const paths = new Set();
  for (const {instrument,locale} of listings) {
    const prefix = 'stores/google-play/' + instrument + '/' + locale;
    const shots = shotsFor(prefix, 'feature-graphic', devices, new Set());
    assert.equal(shots.length, 1);
    assert.equal(shots[0].file, prefix + '/icon/feature-graphic-1024x500.png');
    assert.equal(shots[0].format, 'png');
    assert.deepEqual(shotsFor(prefix, '00-home', devices, new Set()), []);
    paths.add(shots[0].file);
  }
  assert.equal(paths.size, 42);
  const countsFor = device => imageCounts(selection(['--device',device], {}).devices.map(({id}) =>
    ({frames:sceneIdsFor(id).map(scene => ({scene}))})));
  assert.deepEqual(countsFor('feature-graphic'), {storeImages:1, homeImages:0});
  assert.deepEqual(countsFor('desktop'), {storeImages:8, homeImages:1});
  assert.deepEqual(countsFor('all'), {storeImages:33, homeImages:4});
});
