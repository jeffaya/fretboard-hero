const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = vm.createContext({});
context.window = context;
for (const module of ['core/music-theory', 'core/circle-of-fifths', 'core/chord-library', 'core/fretboard-engine', 'core/triad-engine',
  'instruments/guitar', 'instruments/bass-4', 'instruments/ukulele', 'core/pentatonic-renderer', 'core/circle-harmony-data']) {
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

for (const instrument of Object.values(context.FRETBOARD_INSTRUMENTS)) {
  test('Transitions reach the selected root on '+instrument.label,()=>{
    for(let k=0;k<12;k++){
      const key=context.CircleOfFifths.getKey(k);
      for(const progression of key.progressions) for(let i=0;i<progression.length;i++){
        const chordAt=j=>context.CircleHarmonyData.chord(key,key.chords.findIndex(c=>c.degree===progression[j]),instrument);
        const from=chordAt(i),to=chordAt((i+1)%progression.length);
        for(const [level,count] of [['beginner',2],['intermediate',3],['advanced',5]]) {
          const shapes=context.CircleHarmonyData.positions(to,instrument);
          for(let shape=0;shape<shapes.length;shape++){
            const data=context.CircleHarmonyData.transition(key,from,to,instrument,shape,level);
            assert.equal(data.phrase.length,count);
            assert.equal(data.phrase.at(-1).pc,to.rootMidiClass);
            assert.equal(data.end.frets[data.phrase.at(-1).string],data.phrase.at(-1).fret);
            assert.ok(data.phrase.slice(0,-1).every(n=>data.penta.includes(n.pc)));
            assert.ok(data.phrase.every(n=>n.fret>=0&&n.fret<=data.maxFret));
            const {spans,active,phrasePositions}=data.pentaPositions;
            assert.ok(active);
            assert.ok(spans.some(s=>s.id===active.id&&s.from===active.from&&s.to===active.to));
            assert.equal(phrasePositions.length,data.phrase.length);
            const anchor=(key.scalePCs[5]-instrument.courses[instrument.pentatonic.anchorCourse].pc+12)%12;
            const windows=context.PentatonicRenderer.visiblePairs({profile:instrument,anchor,maxFret:data.maxFret});
            assert.deepEqual(spans,context.PentatonicRenderer.positionSpans(windows,data.maxFret));
            for(let n=0;n<data.phrase.length;n++){
              const note=data.phrase[n],ids=Array.from(phrasePositions[n]);
              const expected=data.penta.includes(note.pc)?[...new Set(windows.filter(w=>w.pairs[note.string].includes(note.fret)).map(w=>w.id))]:[];
              assert.deepEqual(ids,expected);
              if(data.penta.includes(note.pc))assert.ok(ids.length>0);
            }
          }
        }
      }
    }
  });
}

test('A minor pentatonic identifies the low F major E-shape as P4',()=>{
  const profile=context.FRETBOARD_INSTRUMENTS.guitar,key=context.CircleOfFifths.getKey(0);
  const from=context.CircleHarmonyData.chord(key,0,profile),to=context.CircleHarmonyData.chord(key,3,profile);
  const grips=context.CircleHarmonyData.positions(to,profile);
  const index=grips.findIndex(g=>g.shape==='E'&&g.frets[0]===1);
  assert.ok(index>=0);
  const data=context.CircleHarmonyData.transition(key,from,to,profile,index);
  assert.equal(data.pentaPositions.active.id,4);
  assert.equal(data.pentaPositions.active.from,0);
  assert.equal(data.pentaPositions.active.to,3);
  assert.equal(data.pentaPositions.phrasePositions.at(-1).length,0,'F is not in A minor pentatonic');
});
