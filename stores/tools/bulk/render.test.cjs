const assert = require('node:assert/strict');
const { test } = require('node:test');
const sharp = require('sharp');
const { locales } = require('../../../scripts/google-play/notes.cjs');
const { loadCopy, createPosterRenderer } = require('./render.cjs');

// The guitar masters mention both a specific instrument and six strings in several languages.
test('all 42 listings have eight localized captions and four-string editions use the right copy', async () => {
  for (const instrument of ['guitar', 'bass', 'ukulele']) {
    for (const locale of locales) {
      const cards = await loadCopy(instrument, locale);
      assert.equal(cards.length, 8);
      for (const card of cards) {
        assert.equal(card.length, 3);
        assert.ok(card.every(line => typeof line === 'string' && line.trim()));
      }
    }
  }
  assert.match((await loadCopy('ukulele', 'en-US'))[5][2], /ukulele/);
  assert.match((await loadCopy('bass', 'fr-FR'))[1][2], /triades/);
  assert.match((await loadCopy('guitar', 'ja-JP'))[6][0], /6本/);
  assert.match((await loadCopy('bass', 'ja-JP'))[6][0], /4本/);
  assert.match((await loadCopy('ukulele', 'zh-CN'))[0][2], /四线谱/);
});

test('both Play formats preserve the incoming screenshot, its aspect ratio and an opaque RGB output', async () => {
  const render = createPosterRenderer();
  const screenshot = await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#fc0804' } }).png().toBuffer();
  const pixel = (bytes, x, y) => Array.from(bytes.subarray((y * 1080 + x) * 3, (y * 1080 + x) * 3 + 3));
  for (const format of ['jpeg', 'png']) {
    const result = await render({ scene: '01-routine', instrument: 'bass', locale: 'ar', screenshot, format });
    const meta = await sharp(result).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height, meta.channels, meta.hasAlpha], [format, 1080, 1920, 3, false]);
    const bytes = await sharp(result).raw().toBuffer();
    assert.ok(pixel(bytes, 568, 628)[0] > 245);
    assert.ok(pixel(bytes, 568, 1780)[0] > 245); // The screen starts at y=604 and ends around y=1799.
    assert.ok(pixel(bytes, 568, 1830)[0] < 20);  // The unused area stays inside the frame.
  }
});
