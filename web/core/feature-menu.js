// Stable positions on the home screen, shared with the Worker and the public pages.
const cards = {
  pentatonic: ['Penta', 'penta'],
  triads: ['Triads', 'triads'],
  arpeggios: ['Arpeggios', 'arpeggios'],
  caged: ['CAGED', 'caged'],
  chords: ['Chords', 'chords'],
  fretmap: ['Map', 'map'],
  quiz: ['Quiz', 'quiz'],
  routine: ['Daily Routine', 'play'],
  rhythm: ['Rhythm', 'rhythm'],
  keyfinder: ['Key Finder', 'key-finder'],
  tuner: ['Tuner', 'tuner'],
  circle: ['Circle of Fifths', 'circle'],
  fundamentals: ['Fundamentals', 'guide']
};

export function homeFeature(slot, instrument) {
  let screen = slot;
  if (slot === 'triads' && instrument === 'bass-4') screen = 'arpeggios';
  if (slot === 'caged' && instrument !== 'guitar') screen = 'chords';
  const [label, artwork] = cards[screen];
  const icon = screen === 'chords' && instrument === 'bass-4' ? 'bass-chords' : artwork;
  return {screen, label, icon: '/assets/home/' + icon + '.svg'};
}
