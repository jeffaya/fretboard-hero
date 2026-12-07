const { test } = require('node:test');
const assert = require('node:assert/strict');
const { selection } = require('../bulk.cjs');
const { plan, selectBatch, listingKey } = require('./ci-plan.cjs');

test('PR captures cover all 42 listings exactly once with three or four concurrent workers on twelve runners', () => {
  const options = selection([], {});
  const { include } = plan(options, 'pull_request');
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

test('manual selection keeps one runner per language and requests only the fonts used for posters', () => {
  const { include } = plan(selection([], {}), 'workflow_dispatch');
  assert.equal(include.length, 14);
  assert(include.every(job => job.listings.length === 3 && job.listings.every(key => key.endsWith('/' + job.id))));
  const withFont = pkg => include.filter(job => job.fonts.includes(pkg)).map(job => job.id).sort();
  assert.deepEqual(withFont('fonts-noto-core'), ['ar', 'bn-BD', 'hi-IN']);
  assert.deepEqual(withFont('fonts-noto-cjk'), ['ja-JP', 'ko-KR', 'zh-CN']);
  assert.equal(include.filter(job => !job.fonts.length).length, 8);
  const tablet = selection(['--instrument','bass','--locale','ja','--device','tablet-7'], {});
  assert.deepEqual(plan(tablet, 'workflow_dispatch').include, [{ id: 'ja-JP', listings: ['bass/ja-JP'], fonts: [] }]);
});
