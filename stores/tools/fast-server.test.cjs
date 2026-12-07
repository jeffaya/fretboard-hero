const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { routeURL, entryScreen, screensForInstrument } = require('../../web/core/routes.js');
const { ogLocales } = require('../../web/core/route-seo.js');
const { startCaptureServer } = require('./fast-server.cjs');

test('serves the real bootstrap for every localized instrument route, including Home', async t => {
  const { baseURL, close } = await startCaptureServer();
  t.after(close);
  for (const instrument of ['guitar', 'bass-4', 'ukulele']) {
    for (const lang of Object.keys(ogLocales)) {
      await Promise.all(['home', ...screensForInstrument(instrument)].map(async screen => {
        const url = routeURL(screen, baseURL + '/?lang=' + lang, instrument);
        const response = await fetch(url);
        assert.equal(response.status, 200, url.href);
        assert.equal(response.url, url.href);
        assert.equal(entryScreen(new URL(response.url)), screen);
        const html = await response.text();
        assert.ok(html.includes(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`));
        assert.match(html, /src="\/bootstrap\.js\?/);
      }));
    }
  }
});

test('preserves legacy route queries, font MIME, HTTP caching, and the local-only unlocked config', async t => {
  const { baseURL, close } = await startCaptureServer();
  t.after(close);
  const redirected = await fetch(baseURL + '/?screen=learn&mode=triad&instrument=bass-4&lang=bn&x=1', { redirect: 'manual' });
  assert.equal(redirected.status, 301);
  assert.equal(redirected.headers.get('location'), '/bass/chords?lang=bn&x=1');
  assert.equal((await fetch(baseURL + '/bass/triads')).status, 404);
  for (const [uri, type] of Object.entries({
    '/assets/fonts/noto-ar-500.woff': 'font/woff', '/assets/theme/barlow-condensed-800.woff2': 'font/woff2',
    '/bootstrap.js?version=test': 'text/javascript', '/theme.css': 'text/css', '/locales/ja.json': 'application/json',
  })) {
    const response = await fetch(baseURL + uri, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), type);
    assert.ok(Number(response.headers.get('content-length')) > 0);
    assert.match(response.headers.get('cache-control'), /max-age=/);
    assert.equal(await response.text(), '');
  }
  const source = JSON.parse(await fs.readFile(path.join(__dirname, '../../web/site.config.json'), 'utf8'));
  const config = await (await fetch(baseURL + '/site.config.json')).json();
  assert.deepEqual(config, { ...source, unlocked: true });
  assert.equal(source.unlocked, false);
});

test('rejects unsafe paths and files outside the web root', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fh-store-server-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'web');
  await fs.mkdir(root);
  await fs.writeFile(path.join(root, 'index.html'), '<html lang="en">');
  await fs.writeFile(path.join(root, 'site.config.json'), '{}');
  const outside = path.join(dir, 'outside.json');
  await fs.writeFile(outside, '{}');
  await fs.symlink(dir, path.join(root, 'outside-link'), 'junction');
  const { baseURL, close } = await startCaptureServer({ root });
  t.after(close);
  assert.equal((await fetch(baseURL + '/outside-link/outside.json')).status, 404);
  assert.equal((await fetch(baseURL + '/', { method: 'POST' })).status, 405);
  // Request raw paths without client-side URL normalization.
  for (const pathname of ['/%2e%2e%2foutside.json', '/%00foo', '/%zz', '//host/path', '/foo%5c..%5cfile', '/.env']) {
    const status = await new Promise((resolve, reject) => {
      http.get(baseURL, { path: pathname }, response => { response.resume(); resolve(response.statusCode); }).on('error', reject);
    });
    assert.equal(status, 400, pathname);
  }
});
