const path = require('node:path');
const { locales } = require('../../scripts/google-play/notes.cjs');
const apps = require('../../app/instruments.json');

const instruments = Object.fromEntries(Object.entries(apps).map(([appInstrument, {iconKey}]) =>
  [iconKey, {appInstrument, profileId: appInstrument === 'guitar' ? 'guitar-6' : appInstrument,
    strings: appInstrument === 'guitar' ? 6 : 4}]));
const languageFor = locale => ['pt-BR', 'zh-CN'].includes(locale) ? locale : locale.split('-')[0];

function listingFor(instrument, locale) {
  if (!Object.hasOwn(instruments, instrument)) throw new Error('Unsupported listing instrument: ' + instrument);
  if (!locales.includes(locale)) throw new Error('Unsupported listing locale: ' + locale);
  return {instrument, ...instruments[instrument], locale, language: languageFor(locale),
    out: path.resolve(__dirname, '../google-play', instrument, locale)};
}

function selectListings(instrument = 'all', locale = 'all') {
  const selected = locale === 'all' ? locales : locales.filter(key => locale === key || locale === languageFor(key));
  if (!selected.length) throw new Error('Unknown listing locale: ' + locale);
  const names = instrument === 'all' ? Object.keys(instruments) : [instrument === 'bass-4' ? 'bass' : instrument];
  return selected.flatMap(key => names.map(name => listingFor(name, key)));
}

module.exports = { listingFor, selectListings };
