(() => {
  'use strict';

  const roles = ['Tonic', 'Supertonic', 'Mediant', 'Subdominant', 'Dominant', 'Submediant', 'Leading tone'];

  function bassFrets(profile, rootPC, quality) {
    const engine = FretboardEngine.createInstrumentEngine(profile);
    const [shape] = TriadEngine.findShapes({engine, rootPC, quality, maxFret: 12, set: profile.defaultTriadSet});
    const frets = Array(engine.stringCount).fill(-1);
    for (const {string, fret} of shape.notes) frets[string] = fret;
    return frets;
  }

  function chord(key, degreeIndex, profile) {
    const {name: symbol, degree} = key.chords[degreeIndex];
    const root = key.scale[degreeIndex];
    const rootPC = key.scalePCs[degreeIndex];
    // MusicTheory numbers pitch classes from A. MIDI and the chord library use C.
    const rootMidiClass = (rootPC + 9) % 12;
    const quality = symbol.endsWith('°') ? 'diminished' : symbol.endsWith('m') ? 'minor' : 'major';
    const notes = [0, 2, 4].map(offset => key.scale[(degreeIndex + offset) % 7]);

    let frets;
    if (profile.family === 'bass') {
      frets = bassFrets(profile, rootPC, quality);
    } else {
      const voicings = FretboardChords.voicings(profile.family, rootMidiClass, quality === 'diminished' ? 'dim' : quality);
      frets = voicings.sort((a, b) => Math.max(...a.frets) - Math.max(...b.frets))[0].frets;
    }
    return {
      symbol, root, rootMidiClass, degree, role: roles[degreeIndex], quality, notes, frets,
      tuning: profile.courses.map(course => course.midi),
      stringNames: profile.courses.map(course => course.name)
    };
  }

  window.CircleHarmonyData = Object.freeze({chord});
})();
