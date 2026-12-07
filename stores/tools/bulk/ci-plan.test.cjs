const { test } = require('node:test');
const assert = require('node:assert/strict');
const { selection } = require('../bulk.cjs');
const { plan } = require('./ci-plan.cjs');
const { locales } = require('../../../scripts/google-play/notes.cjs');

test('PR captures cover all 14 locales exactly once on 12 runners', () => {
  const { include } = plan(selection([], {}), 'pull_request');
  assert.equal(include.length, 12);
  assert.deepEqual(include.flatMap(job => job.locales).sort(), [...locales].sort());
  const pairs = include.filter(job => job.locales.length === 2);
  assert.deepEqual(pairs, [
    { locales: ['ko-KR', 'en-US'], fonts: ['fonts-noto-cjk'] },
    { locales: ['ar', 'es-ES'], fonts: ['fonts-noto-core'] },
  ]);
});

test('manual selection keeps one job per language and requests only fonts used for its posters', () => {
  const { include } = plan(selection([], {}), 'workflow_dispatch');
  assert.equal(include.length, 14);
  assert(include.every(job => job.locales.length === 1));
  const withFont = pkg => include.filter(job => job.fonts.includes(pkg)).flatMap(job => job.locales).sort();
  assert.deepEqual(withFont('fonts-noto-core'), ['ar', 'bn-BD', 'hi-IN']);
  assert.deepEqual(withFont('fonts-noto-cjk'), ['ja-JP', 'ko-KR', 'zh-CN']);
  assert.equal(include.filter(job => !job.fonts.length).length, 8);
  const tablet = selection(['--instrument','bass','--locale','ja','--device','tablet-7'], {});
  assert.deepEqual(plan(tablet, 'workflow_dispatch').include, [{ locales: ['ja-JP'], fonts: [] }]);
});
