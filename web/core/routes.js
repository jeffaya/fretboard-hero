import {homeFeature} from './feature-menu.js';

// Shared by the browser, Worker and sitemap generator. Instrument IDs also
// identify store builds; the public bass URL uses the shorter instrument name.
const instrumentSlugs = Object.freeze({guitar:'guitar', 'bass-4':'bass', ukulele:'ukulele'});
const slugs = Object.freeze({
  pentatonic:'pentatonic', triads:'triads', arpeggios:'arpeggios', caged:'caged', chords:'chords',
  fretmap:'fretboard-map', quiz:'quiz', routine:'routine', rhythm:'rhythm', keyfinder:'key-finder', tuner:'tuner', circle:'circle-of-fifths'
});
const legacyPaths = new Map([
  ['/practice','learn'], ['/learn','learn'], ['/practice/learn','learn'],
  ['/practice/quiz','quiz'], ['/practice/daily-routine','routine'], ['/tuner','tuner'],
  ['/explore/fretboard-map','fretmap'], ['/explore/circle-of-fifths','circle']
]);

export function screensForInstrument(instrument) {
  return ['pentatonic', homeFeature('triads',instrument).screen, homeFeature('caged',instrument).screen,
    'fretmap', 'quiz', 'routine', 'rhythm', 'keyfinder', 'tuner', 'circle'];
}
function supports(screen, instrument) {
  // Existing ukulele arpeggio bookmarks retain access to their seventh-chord settings.
  return screensForInstrument(instrument).includes(screen) || (screen === 'arpeggios' && instrument === 'ukulele');
}
export function instrumentFromPath(pathname) {
  const slug = pathname.split('/')[1];
  return Object.keys(instrumentSlugs).find(id => instrumentSlugs[id] === slug) || null;
}
export function routeInstrument(url) {
  const query = url.searchParams.get('instrument');
  return instrumentFromPath(url.pathname) || (Object.hasOwn(instrumentSlugs, query) ? query : 'guitar');
}
export function matchRoute(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/index.html') return 'home';
  const instrument = instrumentFromPath(path);
  if (!instrument) return null;
  return Object.keys(slugs).find(screen => supports(screen, instrument) && path === '/' + instrumentSlugs[instrument] + '/' + slugs[screen]) || null;
}
function legacyScreen(url, instrument) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const screen = legacyPaths.get(path) || (matchRoute(path) === 'home' && url.searchParams.get('screen'));
  if (screen === 'learn' || screen === 'practice') {
    switch (url.searchParams.get('mode')) {
      case 'triad': case 'triads': return instrument === 'bass-4' ? 'chords' : 'triads';
      case 'chord': case 'chords': return instrument === 'guitar' ? 'caged' : 'chords';
      case 'arpeggio': case 'arpeggios': return instrument === 'guitar' ? 'pentatonic' : 'arpeggios';
      default: return 'pentatonic';
    }
  }
  return supports(screen, instrument) ? screen : null;
}
export function entryScreen(url, instrument = routeInstrument(url)) {
  return legacyScreen(url, instrument) || matchRoute(url.pathname) || 'home';
}
export function routeURL(screen, current, instrument) {
  const url = new URL(current);
  instrument ??= routeInstrument(url);
  if (!Object.hasOwn(instrumentSlugs, instrument)) throw new Error('Unknown instrument: ' + instrument);
  if (screen !== 'home' && !supports(screen, instrument)) throw new Error('Unsupported screen: ' + screen + ' (' + instrument + ')');
  url.searchParams.delete('screen');
  url.searchParams.delete('mode');
  url.searchParams.delete('instrument');
  url.hash = '';
  url.pathname = screen === 'home' ? '/' : '/' + instrumentSlugs[instrument] + '/' + slugs[screen];
  if (screen === 'home' && instrument !== 'guitar') url.searchParams.set('instrument', instrument);
  return url;
}
export function legacyDestination(url) {
  const instrument = routeInstrument(url);
  const screen = legacyScreen(url, instrument);
  if (!screen) return null;
  const destination = routeURL(screen, url, instrument);
  destination.hash = url.hash;
  return destination;
}
