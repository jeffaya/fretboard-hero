import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkSite} from '../../scripts/smoke-production.mjs';

const site = 'https://fretboard-hero.com';
const feature = '/bass/arpeggios?lang=fr';
const legacy = '/practice/learn?instrument=bass-4&mode=arpeggio&lang=fr';
const theoryPages = ['/fr/guitare/','/fr/guitare/gamme-mineure-harmonique/','/ja/bass/arpeggio-basics/','/en/ukulele/syncopation/'];
const theoryPage = path => `<link rel="canonical" href="${site+path}"><body data-family="theory"><h1>Lesson</h1><footer class="home-footer"></footer></body>`;
const page = path => `<a data-feature-slot="rhythm"></a><script id="productStructuredData">${JSON.stringify({url:site + path})}</script>`;

test('Production probes distinguish the exercise from a home fallback and check the legacy redirect', async t => {
  const responses = new Map([
    ['/', () => new Response(page('/'))],
    [feature, () => new Response(page(feature))],
    [legacy, () => new Response(null, {status:301, headers:{Location:feature}})],
    ['/sitemap.xml', () => new Response(`<urlset>${[feature,...theoryPages].map(path=>`<url><loc>${site}${path}</loc></url>`).join('')}</urlset>`)],
    ...theoryPages.map(path=>[path,()=>new Response(theoryPage(path))])
  ]);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'manual');
    return responses.get(url.pathname + url.search)();
  });
  await checkSite();
  responses.set(theoryPages[1], () => new Response(theoryPage(theoryPages[0])));
  await assert.rejects(checkSite(), /Wrong theory canonical/);
  responses.set(theoryPages[1], () => new Response(theoryPage(theoryPages[1])));
  responses.set(feature, () => new Response(page('/')));
  await assert.rejects(checkSite(), /Wrong application page/);
  responses.set(feature, () => new Response(page(feature)));
  responses.set(legacy, () => new Response(null, {status:301, headers:{Location:'/'}}));
  await assert.rejects(checkSite(), /Wrong legacy destination/);
});
