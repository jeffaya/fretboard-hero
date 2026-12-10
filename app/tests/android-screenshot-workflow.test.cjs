const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { selection } = require('../../stores/tools/bulk.cjs');

const workflow = readFileSync(path.resolve(__dirname, '../../.github/workflows/publish-android-screenshots.yml'), 'utf8');

test('the Play workflow exposes every generated image type and defaults to all 42 listings', () => {
  const { listings, devices } = selection([], {});
  assert.equal(listings.length, 42);
  for (const key of ['instrument', 'locale', 'device']) {
    const input = workflow.match(new RegExp('^      ' + key + ':(?:\\r?\\n        .+)+', 'm'))[0];
    assert.match(input, /default: all\s*$/m);
    if (key === 'device') {
      const options = input.match(/options:\s*\[([^\]]+)\]/)[1].split(/,\s*/);
      assert.deepEqual(options.sort(), ['all', ...devices.map(device => device.id)].sort());
    }
  }
});

test('desktop-only runs finish with the gallery ZIP before the Google Play credentials job', () => {
  const publish = workflow.split(/^  store-images:/m)[1];
  const guard = publish.split('strategy:')[0];
  assert.match(guard, /github\.ref == 'refs\/heads\/main'/);
  assert.match(guard, /inputs\.device != 'desktop' && needs\.gallery-archive\.result == 'success'/);
});
