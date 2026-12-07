const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { legacyDestination, matchRoute } = require('../../web/core/routes.js');
const { requestedLocale } = require('../../web/core/route-seo.js');

const web = path.resolve(__dirname, '../../web');
const types = {
  '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml',
};

async function startCaptureServer({ root = web } = {}) {
  const directory = await fs.realpath(root);
  const [page, settings] = await Promise.all([loadAsset('index.html'), loadAsset('site.config.json')]);
  if (!page || !settings) throw new Error('Expected index.html and site.config.json inside the capture web root.');
  const shell = page.bytes.toString('utf8');
  const config = JSON.parse(settings.bytes);
  const captureConfig = Buffer.from(JSON.stringify({ ...config, unlocked: true }));
  const assets = new Map();
  const shells = new Map();

  async function loadAsset(name) {
    const file = await fs.realpath(path.join(directory, name));
    if (!file.startsWith(directory + path.sep) || !(await fs.stat(file)).isFile()) return null;
    return { bytes: await fs.readFile(file), type: types[path.extname(file)] || 'application/octet-stream' };
  }

  async function respond(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    // Only origin-form paths are served. Check encoded paths before URL normalizes dot segments.
    const raw = req.url.split('?')[0];
    let name;
    try { name = decodeURIComponent(raw); } catch { res.writeHead(400).end(); return; }
    if (!name.startsWith('/') || name.startsWith('//') || /[\\\0]/.test(name) ||
        name.split('/').some(segment => segment.startsWith('.'))) {
      res.writeHead(400).end();
      return;
    }
    const url = new URL(req.url, 'http://127.0.0.1');
    const redirect = legacyDestination(url);
    if (redirect) {
      res.writeHead(301, { Location: redirect.pathname + redirect.search }).end();
      return;
    }

    let asset;
    if (matchRoute(url.pathname)) {
      // bootstrap.js reads the original location, loads the instrument and mounts the matching screen.
      const locale = requestedLocale(url) || 'en';
      if (!shells.has(locale)) {
        shells.set(locale, Buffer.from(shell.replace('<html lang="en">', `<html lang="${locale}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}">`)));
      }
      asset = { bytes: shells.get(locale), type: 'text/html' };
    } else if (url.pathname === '/site.config.json') {
      asset = { bytes: captureConfig, type: 'application/json' };
    } else {
      if (name.endsWith('/')) name += 'index.html';
      if (!assets.has(name)) assets.set(name, loadAsset(name));
      try { asset = await assets.get(name); }
      catch (error) {
        assets.delete(name);
        if (!['ENOENT','ENOTDIR'].includes(error.code)) throw error;
      }
    }
    if (!asset) { res.writeHead(404).end(); return; }
    res.writeHead(200, {
      'Content-Type': asset.type,
      'Content-Length': asset.bytes.length,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : asset.bytes);
  }
  const server = http.createServer((req, res) => {
    respond(req, res).catch(error => { console.error(error); res.writeHead(500).end(); });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const close = () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return { baseURL: 'http://127.0.0.1:' + server.address().port, close };
}

module.exports = { startCaptureServer };
