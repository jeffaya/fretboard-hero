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
      const color = root ? 'var(--harmony-blue)' : '#dce8ea';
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

  function createTransitions(panel, instrument, svgEl, advance) {
    const {text,note}=FretboardI18n;
    const section=document.createElement('section');
    section.className='fh-transitions';
    section.id='circleTransitions';
    section.tabIndex=-1;
    section.setAttribute('aria-label',text('Transitions'));
    section.innerHTML='<h3>Chord transitions</h3><p class="fh-transition-flow" data-transition-flow data-no-i18n></p><div class="fh-transition-pair"></div><div class="fh-transition-modes" role="group"></div><div class="fh-transition-position"><button type="button" data-shape-prev aria-label="Previous position">‹</button><span data-shape-label></span><button type="button" data-shape-next aria-label="Next position">›</button></div><div class="fh-transition-board"><p data-scale></p><p data-penta-position class="fh-penta-position" hidden></p><svg role="img" aria-label="Fretboard"></svg><div class="fh-transition-legend"></div></div><div class="fh-transition-levels" role="group"></div><div class="fh-transition-result"><h3>Suggested transition</h3><div class="fh-transition-notes"></div><svg role="img" aria-label="Tablature"></svg><p data-target></p></div><button type="button" class="fh-transition-next">Next transition →</button>';
    panel.querySelector('.fh-overview').after(section);
    const get=s=>section.querySelector(s);
    let mode='overlay', level='intermediate', position=0, selection;
    const positionColors=PentatonicRenderer.positionColors();
    const boardSvg=get('.fh-transition-board svg');
    let boardWidth=370;
    const measuredBoardWidth=()=>getComputedStyle(boardSvg).getPropertyValue('--fh-board-fluid').trim()==='1'
      ? Math.max(370,Math.min(900,Math.round(boardSvg.getBoundingClientRect().width))) : 370;
    const modes=[['penta','Penta'],['positions',instrument.family==='guitar'?'CAGED':'Positions'],['overlay','Overlay']];
    function buttons(selector,items,choose) {
      return items.map(([id,label])=>{
        const b=document.createElement('button');b.type='button';b.textContent=text(label);
        b.dataset.value=id;b.addEventListener('click',()=>choose(id));get(selector).append(b);return b;
      });
    }
    const modeButtons=buttons('.fh-transition-modes',modes,value=>{mode=value;render()});
    const levels=buttons('.fh-transition-levels',[['beginner','Beginner'],['intermediate','Intermediate'],['advanced','Advanced']],value=>{level=value;render()});
    get('[data-shape-prev]').addEventListener('click',()=>{position=(position+selection.data.alternatives.length-1)%selection.data.alternatives.length;render()});
    get('[data-shape-next]').addEventListener('click',()=>{position=(position+1)%selection.data.alternatives.length;render()});
    get('.fh-transition-next').addEventListener('click',advance);
    const pcLabel=(key,pc)=>note(key.scale[key.scalePCs.findIndex(p=>(p+9)%12===pc)]||FretboardChords.roots[pc]);
    function render() {
      if(!selection)return;
      const {key,from,to}=selection;
      const data=CircleHarmonyData.transition(key,from,to,instrument,position,level);selection.data=data;
      const {start,end,alternatives,phrase,pentaPositions}=data;
      const strings=from.tuning.length;
      modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===mode)));
      levels.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===level)));
      get('.fh-transition-position').hidden=mode==='penta';
      get('[data-shape-label]').textContent=note(to.symbol)+' · '+(end.shape?end.shape+' · ':'')+(position+1)+' / '+alternatives.length;
      const flow=get('[data-transition-flow]');
      const source=document.createElement('span'),destination=document.createElement('span');
      source.textContent=note(from.symbol);destination.textContent=note(to.symbol);
      flow.replaceChildren(source,' → ',destination);
      const pair=get('.fh-transition-pair');pair.replaceChildren();
      for(const [chord,grip] of [[from,start],[to,end]]) {
        const figure=document.createElement('figure'), title=document.createElement('strong');
        title.textContent=note(chord.symbol);figure.append(title);
        const svg=svgEl('svg',{viewBox:'0 0 177 128',role:'img','data-no-i18n':''});
        drawDiagram(svg,{...chord,frets:grip.frets},null,chord.symbol,note,svgEl);
        // Render the index barre using the existing diagram geometry and curated fingering.
        const pressed=grip.frets.filter(f=>f>0), first=Math.max(...pressed)>4?Math.min(...pressed):1;
        const rows=Math.max(4,...pressed.map(f=>f-first+1));
        for(const barre of grip.barres||[]) {
          const y=22+(barre.fret-first+.5)*76/rows;
          svg.insertBefore(svgEl('line',{x1:28+120*barre.from/(chord.tuning.length-1),x2:28+120*barre.to/(chord.tuning.length-1),y1:y,y2:y,stroke:'var(--ui-blue)','stroke-width':5,'stroke-linecap':'round'}),svg.children[rows+2]);
        }
        figure.append(svg);pair.append(figure);
      }
      const showPenta=mode==='penta'||mode==='overlay', showChord=mode!=='penta';
      get('[data-scale]').textContent=(showPenta?FretboardI18n.keyName(key.scale[5],'minor')+' '+text('Pentatonic'):'')+(showPenta&&showChord?' + ':'')+(showChord?note(to.symbol):'');
      const active=mode==='overlay'?pentaPositions.active:null;
      const positionLabel=get('[data-penta-position]');
      positionLabel.hidden=!active;
      positionLabel.replaceChildren();
      if(active){
        const badge=document.createElement('b');
        badge.textContent='P'+active.id;
        positionLabel.style.setProperty('--position-color',positionColors[active.id-1]);
        positionLabel.append(badge,document.createTextNode(text('Frets '+active.from+'–'+active.to)));
      }
      boardWidth=measuredBoardWidth();
      renderBoard(key,from,data);
      const legend=get('.fh-transition-legend');legend.replaceChildren();
      for(const [label,color,visible] of [['Pentatonic','var(--ui-purple)',showPenta],[instrument.family==='bass'?'Arpeggio':'Chord','var(--ui-green)',showChord],['Transition','var(--feedback-close)',mode==='overlay']])if(visible){const item=document.createElement('span');item.style.setProperty('--legend-color',color);item.textContent=text(label);legend.append(item)}
      const chips=get('.fh-transition-notes');chips.replaceChildren();
      phrase.forEach((n,i)=>{
        const step=document.createElement('span'),chip=document.createElement('b'),positions=document.createElement('small');
        step.className='fh-transition-step';
        chip.textContent=pcLabel(key,n.pc);
        if(i===phrase.length-1)chip.className='is-target';
        const ids=pentaPositions.phrasePositions[i];
        positions.textContent=ids.length?ids.map(id=>'P'+id).join(' / '):text('Root');
        positions.setAttribute('data-no-i18n','');
        step.append(chip,positions);chips.append(step);
      });
      const tab=get('.fh-transition-result svg');tab.setAttribute('viewBox','0 0 370 '+(strings*20+35));tab.replaceChildren();
      const tadd=(tag,attrs,label)=>tab.append(svgEl(tag,attrs,label)), ty=s=>34+(strings-1-s)*20;
      tadd('text',{x:40,y:15,fill:'var(--ui-blue)','text-anchor':'middle','font-weight':800},note(from.symbol));
      tadd('text',{x:345,y:15,fill:'var(--ui-green)','text-anchor':'middle','font-weight':800},note(to.symbol));
      const num=(x,s,value,color)=>{tadd('rect',{x:x-10,y:ty(s)-9,width:20,height:18,fill:'#0d192b'});tadd('text',{x,y:ty(s)+4,fill:color,'text-anchor':'middle','font-weight':800},String(value))};
      from.stringNames.forEach((name,s)=>{tadd('line',{x1:20,x2:365,y1:ty(s),y2:ty(s),stroke:'#48617b'});tadd('text',{x:3,y:ty(s)+4,class:'fh-board-label'},note(name));for(const [grip,x,color] of [[start,40,'var(--ui-blue)'],[end,345,'var(--ui-green)']])if(grip.frets[s]>=0||instrument.family!=='bass')num(x,s,grip.frets[s]<0?'×':grip.frets[s],color)});
      phrase.forEach((n,i)=>num(90+i*200/Math.max(1,phrase.length-1),n.string,n.fret,i===phrase.length-1?'var(--ui-green)':'var(--feedback-close)'));
      get('[data-target]').textContent=text('Target note')+' · '+pcLabel(key,to.rootMidiClass)+' · '+text('Root')+' · '+note(to.symbol);
    }
    // The musical data is unchanged on resize: only the horizontal SVG geometry
    // is redrawn. The phone retains its original 370-unit viewBox.
    function renderBoard(key,from,{end,board,penta,tones,maxFret,phrase,pentaPositions}){
      const showPenta=mode==='penta'||mode==='overlay',showChord=mode!=='penta';
      const active=mode==='overlay'?pentaPositions.active:null;
      const svg=boardSvg, strings=from.tuning.length, height=40+strings*27, dx=(boardWidth-40)/maxFret;
      const rightEdge=boardWidth-4;
      svg.setAttribute('viewBox','0 0 '+boardWidth+' '+(height+(showPenta?22:0)));svg.replaceChildren();
      const add=(tag,attrs,label)=>svg.append(svgEl(tag,attrs,label));
      const x=f=>28+f*dx,y=s=>30+(strings-1-s)*27;
      const boundary=f=>Math.min(rightEdge,Math.max(18,f===0?18:x(f)+dx/2));
      if(active){
        const color=positionColors[active.id-1],left=Math.max(18,x(active.from)-dx/2),right=Math.min(rightEdge,x(active.to)+dx/2);
        add('rect',{x:left,y:20,width:right-left,height:height-36,rx:4,fill:color,'fill-opacity':.07,stroke:color,'stroke-opacity':.5,'stroke-dasharray':'3 3',class:'fh-penta-window','data-position':active.id});
      }
      for(let f=0;f<=maxFret;f++){
        add('text',{x:x(f),y:13,'text-anchor':'middle',class:'fh-board-label'},String(f));
        if(f)add('line',{x1:x(f)-dx/2,x2:x(f)-dx/2,y1:20,y2:height-16,stroke:'#425a73'});
      }
      from.stringNames.forEach((name,s)=>{add('line',{x1:18,x2:rightEdge,y1:y(s),y2:y(s),stroke:'#8299b2'});add('text',{x:3,y:y(s)+4,class:'fh-board-label'},note(name));});
      if(active){
        active.pairs.forEach(([low,high],string)=>{
          if(high<0||low>maxFret)return;
          add('line',{x1:x(Math.max(0,low)),x2:x(Math.min(maxFret,high)),y1:y(string),y2:y(string),stroke:positionColors[active.id-1],'stroke-opacity':.2,'stroke-width':Math.min(14,dx*.68),'stroke-linecap':'round'});
        });
      }
      const chordAt=n=>instrument.family==='bass'?tones.includes(n.pc):end.frets[n.string]===n.fret;
      const marker=(n,fill,stroke,ink,opacity=1)=>{
        const group=svgEl('g',{opacity,'data-string':n.string,'data-fret':n.fret});
        group.append(svgEl('circle',{cx:x(n.fret),cy:y(n.string),r:Math.min(boardWidth>500?10.5:10,dx*.43),fill,stroke,'stroke-width':1.7}),svgEl('text',{x:x(n.fret),y:y(n.string)+3.5,'text-anchor':'middle',fill:ink,'font-size':boardWidth>500?11:10,'font-weight':800},pcLabel(key,n.pc)));
        svg.append(group);
      };
      for(const n of board){
        const p=showPenta&&penta.includes(n.pc),c=showChord&&chordAt(n);
        if(p||c)marker(n,c?'var(--ui-green)':n.pc===(key.scalePCs[5]+9)%12?'var(--ui-purple)':'#702060',p&&c?'var(--ui-purple)':'none',c?'#06251e':'#fff',!active||c||active.pairs[n.string].includes(n.fret)?1:.64);
      }
      if(mode==='overlay'){
        add('polyline',{points:phrase.map(n=>x(n.fret)+','+y(n.string)).join(' '),fill:'none',stroke:'var(--feedback-close)','stroke-width':2,'stroke-dasharray':'3 3'});
        phrase.forEach((n,i)=>{const color=i===phrase.length-1?'var(--ui-green)':'var(--feedback-close)';marker(n,'#101d30',color,color)});
      }
      if(showPenta){
        const spans=pentaPositions.spans;
        const boundaries=[...spans.map(span=>boundary(span.start)),boundary(spans.at(-1).end)];
        const minWidth=Math.min(20,(boundaries.at(-1)-boundaries[0])/spans.length);
        for(let i=1;i<spans.length;i++){
          boundaries[i]=Math.max(boundaries[i-1]+minWidth,Math.min(boundaries[i],boundaries.at(-1)-(spans.length-i)*minWidth));
        }
        spans.forEach((span,i)=>{
          const a=boundaries[i]+1,b=boundaries[i+1]-1,mid=(a+b)/2,guideY=height-1;
          const color=positionColors[span.id-1],selected=active?.id===span.id&&active.from===span.from&&active.to===span.to;
          const group=svgEl('g',{class:'fh-penta-guide','data-position':span.id,'data-active':String(selected),'data-no-i18n':'',opacity:active&&!selected ? .65 : 1});
          group.append(svgEl('title',{},'P'+span.id+' · '+text('Frets '+span.from+'–'+span.to)));
          group.append(svgEl('path',{d:`M ${a} ${guideY-5} V ${guideY} H ${b} V ${guideY-5}`,fill:'none',stroke:color,'stroke-width':selected?2:1}));
          group.append(svgEl('rect',{x:mid-9,y:guideY-5,width:18,height:13,rx:3,fill:selected?color:'#101d30',stroke:color}));
          group.append(svgEl('text',{x:mid,y:guideY+4,'text-anchor':'middle','font-size':9,'font-weight':800,fill:selected?'#101d30':color},'P'+span.id));
          svg.append(group);
        });
      }
    }
    // A viewBox change also changes the SVG's intrinsic height. Defer all
    // writes to the next frame so WebKit never sees a resize feedback loop.
    let boardResizeFrame=0;
    function scheduleBoardResize(){
      if(boardResizeFrame)return;
      boardResizeFrame=requestAnimationFrame(()=>{
        boardResizeFrame=0;
        if(!selection?.data||!boardSvg.getClientRects().length)return;
        const width=measuredBoardWidth();
        if(width===boardWidth)return;
        boardWidth=width;
        renderBoard(selection.key,selection.from,selection.data);
      });
    }
    const boardObserver=new ResizeObserver(scheduleBoardResize);
    boardObserver.observe(boardSvg.parentElement);
    // Media queries can change the fluid-width flag without changing the box.
    window.addEventListener('resize',scheduleBoardResize);
    return {update(key,from,to){if(!selection||selection.key.index!==key.index||selection.from.symbol!==from.symbol||selection.to.symbol!==to.symbol)position=0;selection={key,from,to};render()}};
  }

  function mountSectionNavigation(panel) {
    const nav=panel.closest('.circle-screen')?.querySelector('.circle-section-nav');
    if(!nav)return;
    for(const button of nav.querySelectorAll('[data-circle-target]')){
      const target=document.getElementById(button.dataset.circleTarget);
      if(!target)continue;
      button.addEventListener('click',()=>{
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start',behavior:'auto'});
      });
    }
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

    const transitions = createTransitions(panel,instrument,svgEl,()=>{
      stop();
      const next=((step??-1)+1)%patterns[pattern].length;
      selectChord(patterns[pattern][next],next);
    });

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
      transitions.update(key,chord,chords[patterns[pattern][((step??-1)+1)%patterns[pattern].length]]);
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

    mountSectionNavigation(panel);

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
