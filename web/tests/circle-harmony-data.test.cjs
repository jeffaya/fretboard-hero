const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = vm.createContext({});
context.window = context;
for (const module of ['core/music-theory', 'core/circle-of-fifths', 'core/chord-library', 'core/fretboard-engine', 'core/triad-engine',
  'instruments/guitar', 'instruments/bass-4', 'instruments/ukulele', 'core/circle-harmony-data']) {
  vm.runInContext(fs.readFileSync(`web/${module}.js`, 'utf8'), context, {filename: module});
}

function pitchClass(note) {
  const natural = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11};
  return (natural[note[0]] + (note.includes('♯') ? 1 : note.includes('♭') ? -1 : 0) + 12) % 12;
}

for (const instrument of Object.values(context.FRETBOARD_INSTRUMENTS)) {
  test(`Circle diagrams sound the three correctly spelled tones in every key on ${instrument.label}`, () => {
    for (let index = 0; index < 12; index++) {
      const key = context.CircleOfFifths.getKey(index);
      for (let degree = 0; degree < 7; degree++) {
        const chord = context.CircleHarmonyData.chord(key, degree, instrument);
        const name = `${key.name} major / ${key.chords[degree].name}`;
        const notes = [0, 2, 4].map(offset => key.scale[(degree + offset) % 7]);
        assert.equal(chord.symbol, key.chords[degree].name, name);
        assert.deepEqual(Array.from(chord.notes), notes, name);
        assert.equal(chord.rootMidiClass, pitchClass(notes[0]), name);
        const tuning = Array.from(instrument.courses, string => string.midi);
        assert.deepEqual(Array.from(chord.tuning), tuning, name);
        assert.equal(chord.frets.length, tuning.length, name);
        assert.ok(chord.frets.every(fret => Number.isInteger(fret) && fret >= -1 && fret <= instrument.maxFret), name);
        const soundingNotes = tuning.flatMap((midi, string) =>
          chord.frets[string] < 0 ? [] : [(midi + chord.frets[string]) % 12]);
        assert.deepEqual(new Set(soundingNotes), new Set(notes.map(pitchClass)), name);
      }
    }
  });
}
