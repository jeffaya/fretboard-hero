import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';

const production = 'https://fretboard-hero.com';
const feature = '/bass/arpeggios?lang=fr';
const legacy = '/practice/learn?instrument=bass-4&mode=arpeggio&lang=fr';

export async function checkSite(origin = production) {
  async function request(path, status) {
    const response = await fetch(new URL(path, origin), {
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(8000)
    });
    assert.equal(response.status, status, `${path} returned HTTP ${response.status}, expected ${status}`);
    return response;
  }

  async function checkPage(path) {
    const response = await request(path, 200);
    const html = await response.text();
    const structured = html.match(/<script\b[^>]*\bid=["']productStructuredData["'][^>]*>([\s\S]*?)<\/script>/i);
    assert.ok(structured, `Missing application metadata on ${path}`);
    assert.equal(JSON.parse(structured[1]).url, new URL(path, production).href, `Wrong application page on ${path}`);
    if (path === '/') assert.match(html, /data-feature-slot=["']rhythm["']/, 'Missing Rhythm on the home page');
  }

  async function checkRedirect() {
    const response = await request(legacy, 301);
    const location = response.headers.get('location');
    assert.ok(location, `Missing Location on ${legacy}`);
    assert.equal(new URL(location, origin).href, new URL(feature, origin).href, 'Wrong legacy destination');
  }

  async function checkSitemap() {
    const response = await request('/sitemap.xml', 200);
    const xml = await response.text();
    assert.match(xml, /<urlset\b/, 'Missing sitemap root element');
    assert.ok(xml.includes(`<loc>${production}${feature}</loc>`), 'Missing bass arpeggios in sitemap');
  }

  await Promise.all([checkPage('/'), checkPage(feature), checkRedirect(), checkSitemap()]);
}

if (import.meta.main) {
  for (let attempt = 1; ; attempt++) {
    try {
      await checkSite(process.argv[2]);
      console.log('Home, bass arpeggios, legacy redirect and sitemap passed.');
      break;
    } catch (error) {
      if (attempt === 3) throw error;
      console.warn(`Attempt ${attempt}: ${error.message}. Retrying in 3 seconds.`);
      await delay(3000);
    }
  }
}
