const path = require('node:path');
const {homeFeature} = require('../../../web/core/feature-menu.js');

// Reflow a dedicated, fully initialized home page. Do not maintain a second
// instrument menu, translation dictionary or wordmark crop in the store tools.
async function renderFeatureGraphic({page, listing}) {
  const home = page.locator('#home.active');
  const slots = await home.locator('[data-feature-slot]').evaluateAll(links => links.map(link => link.dataset.featureSlot));
  if (slots.length !== 11 || new Set(slots).size !== slots.length) throw Error('Expected eleven distinct home features');
  const features = slots.map(slot => homeFeature(slot, listing.appInstrument));
  await page.addStyleTag({path: path.join(__dirname, 'feature-graphic.css')});
  await home.evaluate(async (root, {features, language, appInstrument}) => {
    if (document.documentElement.lang !== language || window.FRETBOARD_SITE_CONFIG.instrument !== appInstrument) {
      throw Error('Wrong feature graphic language or instrument');
    }
    const product = window.FRETBOARD_ACTIVE_PRODUCT;
    const mark = window.FretboardWordmarks.get(language, product.branding.instrumentName);
    const logo = root.querySelector('.hero-logo svg');
    if (logo?.getAttribute('viewBox') !== product.assets.heroLogoViewport ||
        logo.querySelector('image').getAttribute('href') !== '/' + mark.asset) throw Error('Wrong home wordmark');
    const slogan = root.querySelector('.tagline');
    if (!slogan.textContent.trim() || (language !== 'en' && slogan.textContent.startsWith('MASTER THE '))) {
      throw Error('Missing localized home tagline');
    }

    const links = [...root.querySelectorAll('[data-feature-slot]')];
    for (const [index, link] of links.entries()) {
      const {screen, label, icon} = features[index];
      const title = link.querySelector('strong');
      if (link.querySelector('img').getAttribute('src') !== icon ||
          title.textContent.trim() !== window.FretboardI18n.text(label)) throw Error('Wrong home feature: ' + screen);
      // Localize the musical acronym with the existing chord label where available.
      if (screen === 'caged' && language !== 'en') title.textContent = window.FretboardI18n.text('CAGED chords');
    }
    const scene = getComputedStyle(root).backgroundImage.match(/url\(["']?([^"')]+)/);
    if (!scene) throw Error('Missing concert backdrop');
    const backdrop = new Image();
    backdrop.src = scene[1];
    await Promise.all([backdrop.decode(), ...links.map(link => link.querySelector('img').decode()), document.fonts.ready]);

    // Keep words intact. Allow two balanced lines, then shrink only the labels that need it.
    function fit(element, height, minimum) {
      let size = parseFloat(getComputedStyle(element).fontSize);
      while (element.scrollWidth > element.clientWidth || element.scrollHeight > height) {
        if (--size < minimum) throw Error('Feature text does not fit: ' + element.textContent);
        element.style.fontSize = size + 'px';
      }
    }
    fit(slogan, 76, 18);
    for (const link of links) fit(link.querySelector('strong'), 56, 15);
    await document.fonts.ready;
    const frame = root.getBoundingClientRect();
    for (const element of [logo, slogan, ...links]) {
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height || box.left < frame.left || box.right > frame.right ||
          box.top < frame.top || box.bottom > frame.bottom) throw Error('Clipped or missing feature graphic content');
    }
  }, {features, language: listing.language, appInstrument: listing.appInstrument});
  return home.screenshot({type:'png', scale:'css', animations:'disabled'});
}

module.exports = {renderFeatureGraphic};
