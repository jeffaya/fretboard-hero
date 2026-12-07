const fs = require('node:fs');
const { selection } = require('../bulk.cjs');
const { fontPackageFor } = require('./poster-fonts.cjs');

// These pairs took 48 s and 53 s of combined capture time in run 47772560487.
// Each shares one runner installation and leaves room for the other pull-request checks.
const prPairs = [['ko-KR', 'en-US'], ['ar', 'es-ES']];

function plan({ listings, devices }, event) {
  const remaining = new Set(listings.map(listing => listing.locale));
  const withPosters = devices.some(device => device.id === 'phone');
  const include = [];
  for (const locale of remaining) {
    const pair = event === 'pull_request' && prPairs.find(pair => pair.includes(locale));
    const locales = pair ? pair.filter(lang => remaining.has(lang)) : [locale];
    const fonts = withPosters ? [...new Set(locales.map(fontPackageFor).filter(Boolean))] : [];
    include.push({ locales, fonts });
    for (const lang of locales) remaining.delete(lang);
  }
  return { include };
}

if (require.main === module) {
  const matrix = JSON.stringify(plan(selection(['--plan']), process.env.GITHUB_EVENT_NAME));
  console.log(matrix);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'matrix=' + matrix + '\n');
}

module.exports = { plan };
