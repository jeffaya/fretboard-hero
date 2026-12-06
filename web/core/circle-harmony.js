(() => {
  'use strict';

  function createChordPlayer(onUnavailable) {
    let context, output, revision = 0;

    function mute() {
      revision++;
      if (output) {
        const old = output;
        old.gain.setTargetAtTime(.0001, context.currentTime, .012);
        setTimeout(() => old.disconnect(), 100);
        output = null;
      }
    }

    async function play(chord) {
      mute();
      const current = revision;
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        context ??= new Audio();
        if (context.state !== 'running') await context.resume();
        if (current !== revision) return;
        if (context.state !== 'running') throw new Error('Audio suspended');

        const start = context.currentTime + .015;
        output = context.createGain();
        output.gain.value = .48;
        output.connect(context.destination);
        let stringsPlayed = 0;
        chord.frets.forEach((fret, string) => {
          if (fret < 0) return;
          const at = start + stringsPlayed++ * .029;
          const voice = context.createOscillator();
          const filter = context.createBiquadFilter();
          const envelope = context.createGain();
          voice.type = 'triangle';
          voice.frequency.value = 440 * 2 ** ((chord.tuning[string] + fret - 69) / 12);
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(3300, at);
          filter.frequency.exponentialRampToValueAtTime(680, at + .9);
          envelope.gain.setValueAtTime(.0001, at);
          envelope.gain.exponentialRampToValueAtTime(.16, at + .009);
          envelope.gain.exponentialRampToValueAtTime(.035, at + .3);
          envelope.gain.exponentialRampToValueAtTime(.0001, at + 1.45);
          voice.connect(filter);
          filter.connect(envelope);
          envelope.connect(output);
          voice.onended = () => { voice.disconnect(); filter.disconnect(); envelope.disconnect(); };
          voice.start(at);
          voice.stop(at + 1.5);
        });
      } catch {
        if (current === revision) onUnavailable();
      }
    }

    function close() {
      mute();
      const old = context;
      context = null;
      if (old && old.state !== 'closed') old.close().catch(() => {});
    }

    return {play, mute, close};
  }

  function drawDiagram(svg, chord, prior, name, note, svgEl) {
    const {frets, tuning, stringNames, rootMidiClass} = chord;
    const pressed = frets.filter(fret => fret > 0);
    const start = Math.max(...pressed) > 4 ? Math.min(...pressed) : 1;
    const rows = Math.max(4, ...pressed.map(fret => fret - start + 1));
    const left = 28, top = 22, width = 120, spacing = 76 / rows;
    const bottom = top + rows * spacing;
    const place = (tag, attrs, label) => svg.append(svgEl(tag, attrs, label));

    svg.replaceChildren();
    svg.setAttribute('aria-label', name + ' · ' + frets.map((fret, i) =>
      note(stringNames[i]) + ' ' + (fret < 0 ? '×' : fret)).join(', '));
    place('rect', {x:left, y:top, width, height:bottom-top, rx:1, fill:'#101f29'});
    for (let row = 0; row <= rows; row++) {
      const y = top + row * spacing;
      const nut = row === 0 && start === 1;
      place('line', {x1:left, x2:left+width, y1:y, y2:y, stroke:nut?'#e2e9e9':'#526774', 'stroke-width':nut?3.2:1.2});
    }
    if (start > 1) place('text', {x:left-6, y:top+spacing*.7, fill:'#d8e2e3', 'font-size':10, 'text-anchor':'end'}, String(start));

    frets.forEach((fret, i) => {
      const x = left + width * i / (frets.length - 1);
      const root = (tuning[i] + fret) % 12 === rootMidiClass;
      const color = root ? 'var(--harmony-mint)' : '#dce8ea';
      place('line', {x1:x, x2:x, y1:top, y2:bottom, stroke:'#95a8b4', 'stroke-width':1.6-i*.15});
      if (fret > 0) {
        const cy = top + (fret - start + .5) * spacing;
        place('circle', {cx:x, cy, r:7.3, fill:color, stroke:'#10232a', 'stroke-width':1.4});
        if (root) place('circle', {cx:x, cy, r:2.5, fill:'#144a4b'});
        if (fret === prior?.frets[i]) {
          place('circle', {cx:x, cy, r:9.1, fill:'none', stroke:'var(--harmony-magenta)', 'stroke-width':1.8});
        }
      } else if (fret === 0) {
        place('circle', {cx:x, cy:10, r:4.3, stroke:color, 'stroke-width':1.8, fill:'none'});
        if (root) place('circle', {cx:x, cy:10, r:1.5, fill:color});
      } else {
        place('path', {d:`M${x-3.6} 6.4l7.2 7.2m0-7.2l-7.2 7.2`, fill:'none', stroke:'#899eac', 'stroke-width':1.7, 'stroke-linecap':'round'});
      }
      place('text', {x, y:115, fill:'#cddcdf', 'font-size':11, 'text-anchor':'middle'}, note(stringNames[i]));
    });
  }

  function create(panel, {instrument, selectKey, svgEl}) {
    const get = selector => panel.querySelector(selector);
    const {text, note, keyName} = FretboardI18n;
    const patternSelect = get('[data-pattern]'), status = get('[data-status]');
    const shared = get('[data-shared]'), audioMessage = get('.fh-audio-message');
    let key, chords, patterns, degree = 5, pattern = 2, step = 0, previous = null;
    let timer, playing = false;

    function makeButtons(group, count, choose) {
      return Array.from({length:count}, (_, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('data-no-i18n', '');
        button.append(document.createElement('small'), document.createElement('strong'));
        button.addEventListener('click', () => choose(i));
        group.append(button);
        return button;
      });
    }

    const family = makeButtons(get('.fh-family'), 7, index => {
      stop();
      const order = patterns[pattern];
      const match = order[step] === index ? step : order.indexOf(index);
      selectChord(index, match < 0 ? null : match);
    });
    const track = makeButtons(get('.fh-track'), 4, index => {
      stop();
      selectChord(patterns[pattern][index], index);
    });
    const player = createChordPlayer(() => {
      stop();
      audioMessage.hidden = false;
    });

    const ticks = get('[data-ticks]');
    for (let tick = 1; tick < 14; tick++) {
      const p = tick / 14, x = 14 + 132*p, y = 55 - 190*p*(1-p);
      ticks.append(svgEl('path', {d:`M${x} ${y-4} l${(p-.5)*3} -3.5`, stroke:'#60929a', 'stroke-width':1}));
    }
    get('[data-position]').textContent = text({guitar:'Guitar position', bass:'Bass position', ukulele:'Ukulele position'}[instrument.family]);

    const chordName = chord => chord.quality === 'diminished'
      ? note(chord.root) + ' ' + text('Diminished').toLocaleLowerCase(FretboardI18n.locale)
      : keyName(chord.root, chord.quality);

    function buttonText(button, chord) {
      button.children[0].textContent = chord.degree;
      button.children[1].textContent = chord.symbol;
      button.setAttribute('aria-label', chord.degree + ' · ' + chordName(chord));
    }

    function describeChange(chord, prior) {
      shared.replaceChildren();
      if (!prior) {
        const position = text(chord.frets.includes(0) ? 'Open position' : 'Closed position');
        shared.textContent = position + ' · ' + text('Strings played') + ' · ' + chord.frets.filter(f => f >= 0).length;
        return;
      }
      const common = chord.notes.filter(n => prior.notes.includes(n));
      if (!common.length) {
        shared.textContent = prior.symbol + ' → ' + chord.symbol + ' · ' + text('All three notes change');
        return;
      }
      shared.append(prior.symbol + ' → ' + chord.symbol + ' · ' + text('Shared notes') + ' · ');
      const highlight = document.createElement('strong');
      highlight.textContent = common.map(note).join(' · ');
      shared.append(highlight);
      const held = chord.frets.filter((f, i) => f > 0 && f === prior.frets[i]).length;
      if (held) {
        const badge = document.createElement('span');
        badge.className = 'fh-same-place';
        badge.textContent = text('Frets held') + ' · ' + held;
        shared.append(' ', badge);
      }
    }

    function renderSelection() {
      const chord = chords[degree], prior = chords[previous];
      for (const [i, button] of family.entries()) button.setAttribute('aria-pressed', String(i === degree));
      for (const [i, button] of track.entries()) {
        if (i === step) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      }
      Array.from(get('.fh-progress').children).forEach((dot, i) => dot.classList.toggle('is-on', step === i));
      const roman = document.createElement('span');
      roman.textContent = chord.degree;
      get('[data-role]').replaceChildren(roman, ' · ' + text(chord.role));
      const symbol = get('[data-symbol]');
      symbol.textContent = chord.root;
      const suffix = chord.symbol.slice(chord.root.length);
      if (suffix) {
        const ending = document.createElement('span');
        ending.textContent = suffix;
        symbol.append(ending);
      }
      const name = chordName(chord);
      get('[data-chord-name]').textContent = name;
      get('.fh-tones').replaceChildren(...chord.notes.map(n => {
        const chip = document.createElement('span');
        chip.setAttribute('data-no-i18n', '');
        chip.textContent = note(n);
        return chip;
      }));
      drawDiagram(get('[data-diagram]'), chord, prior, name, note, svgEl);
      describeChange(chord, prior);
    }

    function renderTrack() {
      patterns[pattern].forEach((index, i) => buttonText(track[i], chords[index]));
    }

    function transport(active) {
      playing = active;
      get('[data-play-label]').textContent = text(active ? 'Stop' : 'Play progression');
      get('[data-play-icon]').classList.toggle('active', active);
    }

    function stop() {
      clearTimeout(timer);
      player.mute();
      transport(false);
    }

    function sound(chord) {
      audioMessage.hidden = true;
      player.play(chord);
    }

    function selectChord(index, newStep) {
      if (degree !== index) previous = degree;
      degree = index;
      step = newStep;
      renderSelection();
      const chord = chords[index];
      status.textContent = chordName(chord) + ' · ' + chord.notes.map(note).join(', ');
      sound(chord);
    }

    function advance(index) {
      if (!playing) return;
      if (index === track.length) { transport(false); return; }
      selectChord(patterns[pattern][index], index);
      if (playing) timer = setTimeout(() => advance(index + 1), 1200);
    }

    patternSelect.addEventListener('change', () => {
      stop();
      pattern = Number(patternSelect.value);
      degree = patterns[pattern][0];
      step = 0;
      previous = null;
      renderTrack();
      renderSelection();
      status.textContent = patternSelect.selectedOptions[0].textContent;
    });
    get('[data-play]').addEventListener('click', () => {
      if (playing) { stop(); return; }
      transport(true);
      advance(0);
    });
    get('[data-listen]').addEventListener('click', () => {
      stop();
      sound(chords[degree]);
    });
    for (const [selector, offset] of [['[data-prev]', -1], ['[data-next]', 1]]) {
      get(selector).addEventListener('click', () => selectKey(key.index + offset));
    }

    function setKey(next) {
      if (key?.index === next.index) return;
      stop();
      key = next;
      previous = null;
      audioMessage.hidden = true;
      chords = key.chords.map((_, i) => CircleHarmonyData.chord(key, i, instrument));
      patterns = key.progressions.map(progression => progression.map(d => chords.findIndex(chord => chord.degree === d)));
      get('[data-key]').textContent = keyName(key.name, 'major');
      get('[data-relative]').textContent = keyName(key.scale[5], 'minor');
      get('#circleSignature').textContent = key.accidentals;
      get('[data-nav-key]').textContent = note(key.name);
      for (const [selector, offset, label] of [['[data-prev]', -1, 'Previous key'], ['[data-next]', 1, 'Next key']]) {
        const neighbor = CircleOfFifths.getKey(key.index + offset);
        get(selector).querySelector('b').textContent = note(neighbor.name);
        get(selector).setAttribute('aria-label', text(label) + ' · ' + keyName(neighbor.name, 'major'));
      }
      chords.forEach((chord, i) => buttonText(family[i], chord));
      renderTrack();
      renderSelection();
      status.textContent = keyName(key.name, 'major');
    }

    function leave() {
      stop();
      player.close();
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
    document.addEventListener('fretboard:tuneropen', leave);
    window.addEventListener('pagehide', leave);
    return {setKey, stop:leave};
  }

  window.CircleHarmony = Object.freeze({create});
})();
