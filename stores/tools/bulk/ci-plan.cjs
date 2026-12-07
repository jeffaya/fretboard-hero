const fs = require('node:fs');
const path = require('node:path');
const { selection, captureBatch } = require('../bulk.cjs');
const { fontPackageFor } = require('./poster-fonts.cjs');

const listingKey = listing => listing.instrument + '/' + listing.locale;

// Keep 12 runners alongside the other PR checks. Each host takes at most one extra listing.
const extraListings = {
  'en-US': ['it-IT', 'id', 'de-DE'],
  'es-ES': ['ko-KR', 'ar', 'pt-BR'],
};

function plan({ listings, devices }, event) {
  const locales = Map.groupBy(listings, listing => listing.locale);
  if (event === 'pull_request') {
    for (const [extra, hosts] of Object.entries(extraListings)) {
      if (!locales.has(extra) || !hosts.every(host => locales.has(host))) continue;
      locales.get(extra).forEach((listing, index) => locales.get(hosts[index % hosts.length]).push(listing));
      locales.delete(extra);
    }
  }
  const withPosters = devices.some(device => device.id === 'phone');
  const include = Array.from(locales, ([id, members]) => ({
    id, listings: members.map(listingKey),
    fonts: withPosters ? [...new Set(members.map(listing => fontPackageFor(listing.locale)).filter(Boolean))] : [],
  }));
  return { include };
}

function selectBatch(options, shard) {
  const wanted = new Set(shard.listings);
  const listings = options.listings.filter(listing => wanted.has(listingKey(listing)));
  if (!listings.length || wanted.size !== shard.listings.length || listings.length !== wanted.size) {
    throw Error('Invalid gallery listing assignment for ' + shard.id);
  }
  return { ...options, listings, workers: Math.min(4, listings.length) };
}

async function main() {
  if (process.argv[2] === 'capture') {
    const shard = JSON.parse(process.env.GALLERY_SHARD);
    const options = selection(['--output', path.join(process.env.RUNNER_TEMP, 'gallery')]);
    const { destination } = await captureBatch(selectBatch(options, shard));
    fs.renameSync(path.join(destination, 'manifest.json'), path.join(destination, 'batch-' + shard.id + '.json'));
    return;
  }
  const matrix = JSON.stringify(plan(selection(['--plan']), process.env.GITHUB_EVENT_NAME));
  console.log(matrix);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'matrix=' + matrix + '\n');
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { plan, selectBatch, listingKey };
