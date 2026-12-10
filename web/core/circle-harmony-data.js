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

  const mod = n => (n % 12 + 12) % 12;
  function positions(chord, profile) {
    if (profile.family === 'bass') {
      return Array.from({length: chord.tuning.length}, (_, string) => ({
        frets: chord.tuning.map((midi, i) => i === string ? mod(chord.rootMidiClass - midi) : -1),
        barres: [], shape: '', kind: 'root'
      }));
    }
    const quality = chord.quality === 'diminished' ? 'dim' : chord.quality;
    const grips = FretboardChords.voicings(profile.family, chord.rootMidiClass, quality)
      .filter(grip => Math.max(...grip.frets) <= (profile.maxFret ?? 21));
    return grips.sort((a,b) => (profile.family === 'guitar' ? Number(b.kind === 'barre') - Number(a.kind === 'barre') : 0)
      || Math.max(...a.frets) - Math.max(...b.frets));
  }

  function transition(key, from, to, profile, position = 0, difficulty = 'intermediate') {
    const engine = FretboardEngine.createInstrumentEngine(profile);
    const start = positions(from, profile)[0], alternatives = positions(to, profile);
    const end = alternatives[position % alternatives.length];
    const maxFret = Math.max(12, ...start.frets, ...end.frets);
    const penta = [0,2,4,7,9].map(n => mod(key.scalePCs[0] + 9 + n));
    const tones = FretboardChords.qualities[to.quality === 'diminished' ? 'dim' : to.quality].intervals.map(n => mod(to.rootMidiClass+n));
    const board = [];
    for(let string=0;string<engine.stringCount;string++) for(let fret=0;fret<=maxFret;fret++) {
      const midi=engine.midiAt(string,fret);
      board.push({string,fret,midi,pc:mod(midi)});
    }
    const targets = board.filter(n => n.pc === to.rootMidiClass && end.frets[n.string] === n.fret);
    const target = targets.sort((a,b) => a.midi-b.midi)[0];
    const source = board.filter(n => start.frets[n.string] === n.fret).sort((a,b)=>a.midi-b.midi)[0];
    const count = {beginner:1, intermediate:2, advanced:4}[difficulty] || 2;
    const candidates = board.filter(n => penta.includes(n.pc) && n.midi !== target.midi);
    // Find a short melodic approach, preferring the destination's register and a comfortable hand position.
    let best = null;
    for(const direction of [-1,1]) {
      const pitches = [...new Set(candidates.filter(n => (n.midi-target.midi)*direction>0).map(n=>n.midi))]
        .sort((a,b)=>Math.abs(a-target.midi)-Math.abs(b-target.midi)).slice(0,count).reverse();
      if(pitches.length!==count)continue;
      let next=target, cost=0, notes=[];
      for(const midi of pitches.slice().reverse()) {
        const distance=n=>Math.abs(n.fret-next.fret)*2+Math.abs(n.string-next.string)+Math.abs(n.midi-next.midi)*.2;
        const chosen=candidates.filter(n=>n.midi===midi).sort((a,b)=>distance(a)-distance(b))[0];
        cost+=distance(chosen);notes.unshift(chosen);next=chosen;
      }
      cost+=Math.abs(next.midi-source.midi)*.35+Math.abs(next.fret-source.fret);
      if(!best||cost<best.cost)best={cost,notes};
    }
    return {start,end,alternatives,board,penta,tones,maxFret,phrase:[...(best?.notes||[]),target]};
  }
  window.CircleHarmonyData = Object.freeze({chord,positions,transition});
})();
