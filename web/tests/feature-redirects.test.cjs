const test = require('node:test');
const assert = require('node:assert/strict');

test('Retired feature links preserve instrument, exercise parameters, locale and anchors', async () => {
  const {legacyDestination, entryScreen, matchRoute} = await import('../core/routes.js');
  for (const [old, expected] of [
    ['/practice/learn?mode=triad', '/guitar/triads'],
    ['/?screen=learn&mode=chord', '/guitar/caged'],
    ['/practice/learn/?instrument=bass-4&mode=arpeggio', '/bass/arpeggios'],
    ['/practice/learn?instrument=bass-4&mode=triad', '/bass/chords'],
    ['/index.html?screen=learn&mode=chord&instrument=ukulele', '/ukulele/chords'],
    ['/?screen=learn&mode=arpeggio&instrument=ukulele', '/ukulele/arpeggios'],
    ['/practice', '/guitar/pentatonic'], ['/learn', '/guitar/pentatonic'],
    ['/practice/daily-routine', '/guitar/routine'], ['/practice/quiz', '/guitar/quiz'],
    ['/explore/fretboard-map', '/guitar/fretboard-map'], ['/tuner', '/guitar/tuner'],
    ['/explore/circle-of-fifths', '/guitar/circle-of-fifths']
  ]) {
    const url = new URL(old, 'https://example.org');
    url.searchParams.set('lang','fr'); url.searchParams.set('root','A'); url.hash = '#practice';
    const target = legacyDestination(url);
    assert.equal(target.href, 'https://example.org' + expected + '?lang=fr&root=A#practice');
    assert.equal(entryScreen(url), matchRoute(target.pathname));
    assert.equal(legacyDestination(target), null);
  }
  for (const path of ['/en/guitar/triads/','/fr/guitare/accords/','/practice/unknown','/bass/caged','/guitar/chords']) {
    assert.equal(matchRoute(path), null, path);
    assert.equal(legacyDestination(new URL(path,'https://example.org')), null, path);
  }
});
