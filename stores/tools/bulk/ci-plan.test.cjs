const { test } = require('node:test');
const assert = require('node:assert/strict');
const { selection } = require('../bulk.cjs');
const { plan, selectBatch, listingKey } = require('./ci-plan.cjs');

test('all 42 listings run exactly once with three or four concurrent workers on twelve runners', () => {
  const options = selection([], {});
  const { include } = plan(options);
  assert.equal(include.length, 12);
  assert.deepEqual(include.map(job => job.listings.length).sort(), [3,3,3,3,3,3,4,4,4,4,4,4]);
  const captured = include.flatMap(shard => {
    const batch = selectBatch(options, shard);
    assert.equal(batch.workers, batch.listings.length);
    return batch.listings.map(listingKey);
  });
  assert.deepEqual(captured.sort(), options.listings.map(listingKey).sort());
  assert.throws(() => selectBatch(options, { id: 'invalid', listings: ['bass/unknown'] }), /Invalid/);
});

test('phone posters and standalone feature graphics get the selected script fonts', () => {
  const { include } = plan(selection([], {}));
  const withFont = pkg => include.filter(job => job.fonts.includes(pkg)).map(job => job.id).sort();
  assert.deepEqual(withFont('fonts-noto-core'), ['ar', 'bn-BD', 'hi-IN']);
  assert.deepEqual(withFont('fonts-noto-cjk'), ['ja-JP', 'ko-KR', 'zh-CN']);
  assert.equal(include.filter(job => !job.fonts.length).length, 6);
  for (const device of ['phone', 'feature-graphic']) {
    assert.deepEqual(plan(selection(['--device', device], {})).include, include);
  }
  const tablets = plan(selection(['--device', 'tablet-7'], {}));
  assert(tablets.include.every(job => job.fonts.length === 0));
});

test('individual instrument, locale and device filters apply to the planned and captured listings', () => {
  const tablet = selection([], { STORE_INSTRUMENT: 'bass-4', STORE_LOCALE: 'ja', STORE_DEVICE: 'tablet-7' });
  const { include } = plan(tablet);
  assert.deepEqual(include, [{ id: 'ja-JP', listings: ['bass/ja-JP'], fonts: [] }]);
  const batch = selectBatch(tablet, include[0]);
  assert.deepEqual(batch.devices.map(device => device.id), ['tablet-7']);
  assert.deepEqual(batch.listings.map(listing => listing.appInstrument), ['bass-4']);
  for (const locale of ['en-US', 'es-ES']) {
    const options = selection(['--locale', locale], {});
    assert.deepEqual(plan(options).include, [{ id: locale, listings: options.listings.map(listingKey), fonts: [] }]);
  }
});
