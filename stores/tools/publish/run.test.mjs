import assert from 'node:assert/strict';
import test from 'node:test';
import { changedDirectories, jobsFor } from './run.mjs';

test('pushes select whole changed galleries without selecting source artwork, draft outputs or store icons', () => {
  const base = 'stores/google-play/guitar/fr-FR';
  const apple = 'stores/apple-app-store/bass/ja/ipad';
  const paths = ['phone/01-map.png', 'phone/02-penta.jpg', 'icon/feature-graphic-1024x500.png', 'icon/app-icon-512x512.png',
    'tablet-7/malformed.webp', 'source/screens-phone/01-map.png', 'android-xr/01-map.png', 'desktop/01-map.png',
    'phone/README.md', 'overview-phone.png'].map(file => base + '/' + file);
  const result = changedDirectories([...paths, apple + '/01-map.png', 'stores/tools/assets/guitar/fr/phone/01-map.png']);
  assert.deepEqual([...result.keys()], [base + '/phone', base + '/icon', base + '/tablet-7', apple]);
});

test('jobs keep stores and instruments isolated while grouping locales in a single application update', () => {
  const sample = {provider: 'google-play', instrument: 'guitar', locale: 'fr-FR', device: 'phone'};
  const jobs = jobsFor([sample, {...sample, locale: 'en-US'}, {...sample, provider: 'app-store', device: 'iphone'},
    {...sample, instrument: 'bass'}]);
  assert.deepEqual(jobs.map(job => [job.provider, job.instrument]), [['google-play', 'guitar'], ['app-store', 'guitar'], ['google-play', 'bass']]);
  assert.deepEqual(jobs[0].slots, [{locale:'fr-FR', device:'phone'}, {locale:'en-US', device:'phone'}]);
});
