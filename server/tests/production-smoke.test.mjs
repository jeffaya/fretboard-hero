import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkSite} from '../../scripts/smoke-production.mjs';

const site = 'https://fretboard-hero.com';
const feature = '/bass/arpeggios?lang=fr';
const legacy = '/practice/learn?instrument=bass-4&mode=arpeggio&lang=fr';
const page = path => `<a data-feature-slot="rhythm"></a><script id="productStructuredData">${JSON.stringify({url:site + path})}</script>`;

test('Production probes distinguish the exercise from a home fallback and check the legacy redirect', async t => {
  const responses = new Map([
    ['/', () => new Response(page('/'))],
    [feature, () => new Response(page(feature))],
    [legacy, () => new Response(null, {status:301, headers:{Location:feature}})],
    ['/sitemap.xml', () => new Response(`<urlset><url><loc>${site}${feature}</loc></url></urlset>`)]
  ]);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'manual');
    return responses.get(url.pathname + url.search)();
  });
  await checkSite();
  responses.set(feature, () => new Response(page('/')));
  await assert.rejects(checkSite(), /Wrong application page/);
  responses.set(feature, () => new Response(page(feature)));
  responses.set(legacy, () => new Response(null, {status:301, headers:{Location:'/'}}));
  await assert.rejects(checkSite(), /Wrong legacy destination/);
});
