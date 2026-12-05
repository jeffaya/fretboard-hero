import wordmarks from './web/core/product-wordmarks.js';
import guideRoutes from './web/core/guide-routes.js';
import {homeFeature} from './web/core/feature-menu.js';
import {menuLabels, routeLocales} from './web/core/route-locales.js';
import {appAlternates, appCanonical, appSummary, ogLocales, requestedLocale} from './web/core/route-seo.js';
import {legacyDestination, matchRoute, routeInstrument, screensForInstrument} from './web/core/routes.js';
import { handlePlayBilling } from './server/play-billing.mjs';
// Social crawlers need instrument metadata in the initial HTML, before JavaScript.
const products = {
  guitar: { name: 'Guitar', key: 'guitar', neck: 'six-string guitar' },
  'bass-4': { name: 'Bass', key: 'bass', neck: 'four-string bass' },
  ukulele: { name: 'Ukulele', key: 'ukulele', neck: 'four-string ukulele' }
};
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/billing/google/verify') return handlePlayBilling(request, env);
    const redirect = legacyDestination(url);
    if (redirect) return Response.redirect(redirect.href, 301);
    const screen = matchRoute(url.pathname);
    const assetUrl = new URL(url);
    if (screen && screen !== 'home') assetUrl.pathname = '/';
    const response = await env.ASSETS.fetch(screen && screen !== 'home' ? new Request(assetUrl, request) : request);
    if (!screen || !response.headers.get('content-type')?.includes('text/html')) return response;
    const instrumentId = routeInstrument(url);
    const instrument = products[instrumentId];
    const language = requestedLocale(url);
    const canonical = appCanonical(screen, instrumentId, language);
    const alternates = appAlternates(screen, instrumentId);
    const localized = routeLocales[language || 'en'];
    const brand = wordmarks.get(language, instrument.name).name;
    const {title, description} = appSummary(screen, instrumentId, brand, localized);
    const image = `https://fretboard-hero.com/assets/instruments/${instrument.key}/og.jpg?v=20261020.1`;
    const labels = menuLabels[language || 'en'];
    const attr = (name, value) => ({ element(el) { el.setAttribute(name, value); } });
    const rewriter = new HTMLRewriter()
      .on('html', { element(el) {
        el.setAttribute('lang', language || 'en');
        el.setAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');
      } })
      .on('head', { element(el) {
        // Only URLs built from the route, instrument and language registries enter this markup.
        el.append(alternates.map(({lang, href}) =>
          `<link rel="alternate" hreflang="${lang}" href="${href.replace(/&/g, '&amp;')}">`
        ).join(''), {html:true});
      } })
      .on('meta[name="application-name"], meta[property="og:site_name"]', attr('content', brand))
      .on('title', { element(el) { el.setInnerContent(title); } })
      .on('link[rel="canonical"]', attr('href', canonical))
      .on('meta[property="og:url"]', attr('content', canonical))
      .on('meta[property="og:locale"]', attr('content', ogLocales[language || 'en']))
      .on('meta[property="og:title"], meta[name="twitter:title"]', attr('content', title))
      .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', attr('content', description))
      .on('meta[property="og:image"], meta[name="twitter:image"]', attr('content', image))
      .on('meta[property="og:image:type"]', attr('content', 'image/jpeg'))
      .on('meta[property="og:image:width"]', attr('content', '1024'))
      .on('meta[property="og:image:height"]', attr('content', '500'))
      .on('meta[property="og:image:alt"], meta[name="twitter:image:alt"]', attr('content', title))
      .on('#home .hero-name', { element(el) { el.setInnerContent(brand); } })
      .on('#productStructuredData', { element(el) {
        el.setInnerContent(JSON.stringify({
          '@context':'https://schema.org', '@type':'WebApplication',
          name:brand, url:canonical, description,
          applicationCategory:'EducationalApplication', operatingSystem:'Web browser',
          isAccessibleForFree:true, inLanguage:language || 'en', image,
          author:{'@type':'Person',name:'Jean-François Seignemorte'},
          featureList:[...screensForInstrument(instrumentId).map(screen => localized[screen][0]), labels.Fundamentals]
        }).replace(/</g, '\\u003c'), {html:true});
      } });
    // These are also the initial crawlable links before the app mounts.
    for (const [selector, label] of Object.entries({homeFretboardLabel:'Fretboard',homeTrainingLabel:'Training',homeTheoryLabel:'Music theory'})) {
      rewriter.on('#'+selector, {element(el) { el.setInnerContent(labels[label]); }});
    }
    for (const slot of [...screensForInstrument('guitar'),'fundamentals']) {
      const {screen:target, label, icon} = homeFeature(slot, instrumentId);
      const selector = `#home a[data-feature-slot="${slot}"]`;
      const guide = slot === 'fundamentals';
      const href = guide ? guideRoutes.route(language || 'en', instrumentId) : appCanonical(target, instrumentId, language);
      rewriter.on(selector, {element(el) {
        el.setAttribute('href', href);
        if (!guide && target !== 'tuner') el.setAttribute('data-go', target);
      }});
      rewriter.on(selector+' img', attr('src', icon));
      rewriter.on(selector+' strong', {element(el) { el.setInnerContent(labels[label] || localized[target][0]); }});
      rewriter.on(selector+' small', {element(el) { el.setInnerContent(guide ? labels['Explanations, diagrams and tips'] : localized[target][1]); }});
    }
    return rewriter.transform(response);
  }
};
