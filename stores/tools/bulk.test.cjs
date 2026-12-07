const test = require('node:test');
const assert = require('node:assert/strict');
const {selection,shotsFor,runQueue} = require('./bulk.cjs');

test('the one-shot plan covers each store locale on all three instruments and all three upload devices', () => {
  const all = selection([], {});
  assert.equal(new Set(all.listings.map(x => x.instrument + '/' + x.locale)).size, 42);
  assert.deepEqual(all.devices.map(v => v.id), ['phone','tablet-7','tablet-10']);
  const bn = selection(['--instrument','bass-4','--locale','bn','--device','phone','--workers','2'], {});
  assert.deepEqual(bn.listings.map(v => [v.appInstrument,v.language,v.locale]), [['bass-4','bn','bn-BD']]);
  assert.equal(bn.workers, 2);
  assert.equal(selection(['--locale','zh-CN'], {}).listings[0].language, 'zh-CN');
  for (const args of [['--locale','zz'],['--device','xr'],['--workers','0']]) {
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

test('home is a full-size preview and exports overlay the existing phone and tablet slots', () => {
  const {devices} = selection([], {});
  const prefix = 'stores/google-play/guitar/fr-FR';
  const existing = new Set([prefix + '/phone/03-pentatonic-1080x1920.png']);
  const home = shotsFor(prefix, '00-home', devices, existing);
  assert.equal(home[0].file, prefix + '/source/home/phone-1080x1920.jpg');
  assert.equal(home[0].scale * home[0].variant.dpr * home[0].variant.width, 1080);
  const shots = shotsFor(prefix, '03-pentatonic', devices, existing);
  assert.deepEqual(shots.map(s => s.format), ['png','jpeg','jpeg']);
  assert.equal(shots[2].file, prefix + '/tablet-10/03-pentatonic-2560x1440.jpg');
});
