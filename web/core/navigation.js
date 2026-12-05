import {routeLocales} from './route-locales.js?v=10.61.0';
import {appAlternates, appCanonical, appSummary, ogLocales, requestedLocale} from './route-seo.js';
import {entryScreen, routeURL, screensForInstrument} from './routes.js';
import {homeFeature} from './feature-menu.js';

export function createNavigation() {
  const native = ['android','ios'].includes(window.Capacitor?.getPlatform?.());
  const listeners = new Set();
  const instrument = window.FRETBOARD_SITE_CONFIG.instrument;
  let screen = entryScreen(new URL(location.href), instrument);

  function metadata() {
    const explicit = requestedLocale(new URL(location.href));
    const locale = window.FretboardI18n.locale;
    const {title, description} = appSummary(screen, instrument, window.FRETBOARD_ACTIVE_PRODUCT.name, routeLocales[locale]);
    const canonical = appCanonical(screen, instrument, explicit);
    for (const {lang, href} of appAlternates(screen, instrument)) {
      let link = document.querySelector(`link[rel="alternate"][hreflang="${lang}"]`);
      if (!link) {
        link = document.createElement('link');
        link.rel = 'alternate';
        link.hreflang = lang;
        document.head.append(link);
      }
      link.href = href;
    }
    document.querySelector('meta[property="og:locale"]')?.setAttribute('content', ogLocales[locale]);
    document.title = title;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonical);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonical);
    for (const selector of ['meta[property="og:title"]','meta[name="twitter:title"]']) document.querySelector(selector)?.setAttribute('content', title);
    for (const selector of ['meta[name="description"]','meta[property="og:description"]','meta[name="twitter:description"]']) document.querySelector(selector)?.setAttribute('content', description);
    if (locale !== 'en') {
      for (const selector of ['meta[property="og:image:alt"]','meta[name="twitter:image:alt"]']) document.querySelector(selector)?.setAttribute('content', title);
    }
    const structured = document.querySelector('#productStructuredData');
    if (structured) {
      const data = JSON.parse(structured.textContent); data.inLanguage = locale; data.url = canonical; data.description = description;
      data.featureList = [...screensForInstrument(instrument).map(id => routeLocales[locale][id][0]), window.FretboardI18n.text('Fundamentals')];
      structured.textContent = JSON.stringify(data);
    }
  }
  function destination(next) {
    return routeURL(next, location.href, instrument);
  }
  function write(next, {replace = false} = {}) {
    screen = next;
    if (!native) {
      const url = destination(screen);
      if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState'](null, '', url);
    }
    metadata();
  }
  function canHandle(event) {
    return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && (!event.currentTarget.target || event.currentTarget.target === '_self');
  }
  for (const link of document.querySelectorAll('#home [data-feature-slot]')) {
    const {screen: target, label, icon} = homeFeature(link.dataset.featureSlot, instrument);
    const i18n = window.FretboardI18n;
    link.querySelector('strong').textContent = i18n.text(label);
    link.querySelector('img').setAttribute('src', icon);
    if (target === 'fundamentals') continue;
    if (target !== 'tuner') link.dataset.go = target;
    link.querySelector('small').textContent = routeLocales[i18n.locale][target][1];
    const url = destination(target);
    link.href = url.pathname + url.search;
  }
  window.addEventListener('popstate', () => {
    screen = entryScreen(new URL(location.href), instrument);
    metadata();
    listeners.forEach(listener => listener(screen));
  });
  function publicURL(target) {
    const url = new URL(appCanonical(target, instrument, requestedLocale(new URL(location.href))));
    const configured = window.FRETBOARD_SITE_CONFIG.publicUrl;
    if (!configured) return url.href;
    try {
      const base = new URL(configured);
      return ['https:','http:'].includes(base.protocol) ? new URL(url.pathname + url.search, base.origin).href : url.href;
    } catch {
      return url.href;
    }
  }
  return {read: () => screen, write, canHandle, publicURL, subscribe: listener => listeners.add(listener)};
}

window.FretboardNavigation = createNavigation();
