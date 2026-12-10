const {test, expect, ready} = require('./fixtures.cjs');
const {listingFor} = require('../../stores/tools/listings.cjs');
const {renderFeatureGraphic} = require('../../stores/tools/bulk/feature-graphic.cjs');

test('Play feature graphic keeps the home artwork, translated menu and brand inside 1024 × 500', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Play graphics use desktop Chromium');
  for (const [instrument, locale, harmony] of [
    ['guitar', 'ja-JP', ['Triads', 'CAGED chords']],
    ['bass', 'fr-FR', ['Arpeggios', 'Chords']],
    ['ukulele', 'ar', ['Triads', 'Chords']],
  ]) {
    const listing = listingFor(instrument, locale);
    await page.goto('/?lang=' + listing.language + '&instrument=' + listing.appInstrument);
    await ready(page);
    const home = page.locator('#home');
    const artwork = () => home.evaluate(root => ({
      logo: root.querySelector('.hero-logo svg').outerHTML,
      tagline: root.querySelector('.tagline').textContent,
      icons: [...root.querySelectorAll('.hero-icon img')].map(img =>
        [img.src, getComputedStyle(img).getPropertyValue('--ui-accent')])
    }));
    const before = await artwork();
    const png = await renderFeatureGraphic({page, listing});
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1024, 500]);
    expect(await artwork()).toEqual(before);
    const labels = await home.locator('.hero-btn strong').allTextContents();
    expect(labels).toHaveLength(10);
    const messages = require('../../web/locales/' + listing.language + '.json');
    expect(labels.slice(1, 3)).toEqual(harmony.map(key => messages[key]));
    const fits = await home.evaluate(root => {
      const frame = root.getBoundingClientRect();
      const elements = root.querySelectorAll('.hero-logo svg, .tagline, .hero-btn, .hero-btn strong, .hero-icon img');
      return [...elements].every(element => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && box.left >= frame.left && box.right <= frame.right &&
          box.top >= frame.top && box.bottom <= frame.bottom && element.scrollWidth <= element.clientWidth + 1;
      });
    });
    expect(fits).toBe(true);
  }
});
