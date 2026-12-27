(() => {
  'use strict';
  const {NOTES,PC,INTERVALS:intervals,mod,noteName}=MusicTheory;
  const product=window.FRETBOARD_ACTIVE_PRODUCT;
  if(!product) throw new Error('No active Fretboard Hero product was configured');
  const instrument=FRETBOARD_INSTRUMENTS[product.instrument];
  if(!instrument) throw new Error(`Missing instrument profile: ${product.instrument}`);
  const engine=FretboardEngine.createInstrumentEngine(instrument);
  const tuning=engine.tuning,STRING_COUNT=engine.stringCount;
  const defaultFretCount=()=>Math.min(engine.maxFret,window.innerWidth<=800?12:((navigator.maxTouchPoints||0)>1&&window.innerWidth<=1366?15:21));
  const {features}=instrument;
  const settings=Object.fromEntries(Object.entries(features).map(([screen,feature])=>[screen,feature.initial]));
  const state={screen:'home',root:'A',quality:'minor',maxFret:defaultFretCount(),fretManual:false,degreeFilter:'all',mapMaxFret:defaultFretCount(),mapFretManual:false,mapNote:window.FRETBOARD_ACCESS.unlocked?'all':'A',quiz:null,quizReveal:null,circleKey:0};
  const featureValue=()=>settings[state.screen];
  // Bass chords use the existing three-string voicings. Guitar CAGED and ukulele use templates.
  const usesTriadVoicings=()=>state.screen==='triads'||(state.screen==='chords'&&instrument.family==='bass');
  const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
  document.body.dataset.screen='home';
  const access=window.FRETBOARD_ACCESS,premium=FretboardAccess.mount(FRETBOARD_SITE_CONFIG,access);window.FRETBOARD_PREMIUM=premium;
   // Editorial links may preselect a musical example without bypassing access rules.
   const entryParams=new URLSearchParams(location.search),requestedKey=entryParams.get('key'),requestedQuality=entryParams.get('quality');
   if(NOTES.includes(requestedKey)){
     if(access.allows('root',requestedKey))state.root=requestedKey;
     if(access.allows('mapNote',requestedKey))state.mapNote=requestedKey;
   }
   if(Object.hasOwn(intervals,requestedQuality)&&access.allows('quality',requestedQuality))state.quality=requestedQuality;
  const rootPC=()=>PC[state.root];
  const thirdPC=()=>mod(rootPC()+intervals[state.quality].third);
  const fifthPC=()=>mod(rootPC()+7);
  let keyFinder, detectedPentaRoot=null;
  const canSelectRoot=root=>access.allows('root',root)||(state.screen==='pentatonic'&&root===detectedPentaRoot);
  function go(screen,{history=true,userGesture=false}={}){
    const isFeature=Object.hasOwn(features,screen);
    const panel=isFeature?$('#featureBoard'):document.getElementById(screen);
    if(!panel?.classList.contains('screen'))return;
    if(state.screen==='keyfinder'&&screen!=='keyfinder')keyFinder?.leave();
    if(state.screen==='pentatonic'&&screen!=='pentatonic'&&detectedPentaRoot!==null){
      detectedPentaRoot=null;if(!access.allows('root',state.root))state.root='A';
    }
    if(state.screen==='circle'&&screen!=='circle')circleHarmony.stop();
    if(state.screen==='rhythm'&&screen!=='rhythm')rhythmSession.leave();
    if(state.screen==='routine'&&screen!=='routine')routineSession.leave();
    if(state.screen==='quiz'&&screen!=='quiz'){
      if(state.quiz?.timer)clearInterval(state.quiz.timer);
      state.quiz=null;state.quizReveal=null;
      $('#resultModal').classList.remove('show');$('#resultModal').setAttribute('aria-hidden','true');
    }
    document.body.dataset.screen=screen;state.screen=screen;
    $$('.screen').forEach(x=>x.classList.remove('active'));panel.classList.add('active');
    if(screen==='keyfinder')keyFinder?.enter();
    if(screen==='routine')routineSession.enter();
    if(screen==='rhythm')rhythmSession.enter({userGesture});
    if(isFeature)renderFeature();
    if(screen==='fretmap')renderFretboardMap();
    if(screen==='circle')renderCircle();
    if(screen==='quiz')prepareQuiz();
    if(history)window.FretboardNavigation?.write(screen);
  }
  window.FretboardNavigation?.subscribe(screen=>{
    // The tuner overlays the current exercise. Closing it through browser
    // history must preserve the session and its microphone choice.
    if(screen!=='tuner'&&screen!==state.screen)go(screen,{history:false});
  });
  // Shared controls live in core/controls.js.
  ['feature','map','routine'].forEach(name=>FretboardControls.bindDrawer({name}));

  // Adaptive select-buttons proxy the existing buttons, so gameplay has
  // one source of truth regardless of responsive presentation.
  function sourceButtonsFor(host){
    const key=host.dataset.selectFor;
    if(key==='mapFrets')return $$('#mapFretControls button[data-map-frets]');
    const src=$('#'+key); if(!src)return [];
    if(key==='fretCountControls')return $$('#fretCountControls button[data-frets]');
    return [...src.querySelectorAll('button')].filter(b=>!b.classList.contains('select-trigger'));
  }
  function refreshSelect(host){
    const buttons=sourceButtonsFor(host); if(!buttons.length){host.innerHTML='';delete host.dataset.selectSignature;host._selectSources=null;return;}
    let trigger=host.querySelector('.select-trigger'), menu=host.querySelector('.select-popover');
    if(!trigger){
      trigger=document.createElement('button');trigger.type='button';trigger.className='select-trigger';trigger.setAttribute('aria-expanded','false');
      menu=document.createElement('div');menu.className='select-popover';menu.id=host.dataset.selectFor+'SelectMenu';menu.setAttribute('role','listbox');trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-controls',menu.id);host.append(trigger,menu);
      trigger.addEventListener('click',e=>{e.stopPropagation();const open=!host.classList.contains('select-open');$$('.control-select.select-open').forEach(other=>{other.classList.remove('select-open');other.querySelector('.select-trigger')?.setAttribute('aria-expanded','false')});host.classList.toggle('select-open',open);trigger.setAttribute('aria-expanded',String(open));});
      host.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();host.classList.remove('select-open');trigger.setAttribute('aria-expanded','false');trigger.focus();return}
        if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
        e.preventDefault();host.classList.add('select-open');trigger.setAttribute('aria-expanded','true');const options=[...menu.querySelectorAll('button')],index=options.indexOf(document.activeElement);options[(index+(e.key==='ArrowDown'?1:options.length-1)+options.length)%options.length]?.focus();
      });
    }
    const signature=JSON.stringify(buttons.map(b=>[b.textContent.trim(),b.classList.contains('active'),b.dataset.premiumLocked]));
    if(host.dataset.selectSignature===signature&&buttons.every((button,i)=>host._selectSources?.[i]===button))return;
    host._selectSources=buttons;
    host.dataset.selectSignature=signature;
    menu.innerHTML='';
    const active=buttons.find(b=>b.classList.contains('active'))||buttons[0];
    trigger.setAttribute('aria-label',`${host.closest('.control-group')?.querySelector('label')?.textContent||'Choose'}: ${active.textContent.trim()}`);
    trigger.innerHTML=`<span class="select-value"><i class="select-icon" aria-hidden="true"></i><span>${active.textContent.trim()}</span></span><svg class="select-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    buttons.forEach(b=>{const o=document.createElement('button');o.type='button';o.className='select-option'+(b.classList.contains('active')?' active':'');o.textContent=b.textContent.trim();if(b.dataset.premiumLocked==='true'){o.dataset.premiumLocked='true';o.classList.add('premium-locked');o.insertAdjacentHTML('beforeend',b.querySelector('.premium-lock').outerHTML)}o.setAttribute('role','option');o.setAttribute('aria-selected',String(b.classList.contains('active')));o.addEventListener('click',()=>{b.click();host.classList.remove('select-open');trigger.setAttribute('aria-expanded','false');requestAnimationFrame(refreshAllSelects)});menu.append(o)});
  }
  function refreshAllSelects(){ $$('.control-select').forEach(refreshSelect); requestAnimationFrame(updateAdaptiveControls); }
  document.addEventListener('click',e=>{if(!e.target.closest('.control-select'))$$('.control-select.select-open').forEach(x=>{x.classList.remove('select-open');x.querySelector('.select-trigger')?.setAttribute('aria-expanded','false')})});

  function updateAdaptiveControls(){
    const toolbars=[$('#featureDrawer'),$('#mapDrawer'),$('#routineDrawer')].filter(Boolean);
    toolbars.forEach(toolbar=>toolbar.querySelectorAll('.control-group').forEach(g=>g.classList.remove('is-select')));
    if(FretboardControls.compactLayout.matches)return;

    toolbars.forEach(toolbar=>{
      const row=toolbar.querySelector('.control-panel')||toolbar;
      const groups=[...toolbar.querySelectorAll('.control-group')];
      // Do not rely on scrollWidth here: several legacy children use visible overflow,
      // which can report a row as fitting even when the groups visually spill/wrap.
      // Measure the canonical groups themselves against the real panel width.
      const fits=()=>{
        const style=getComputedStyle(row);
        const gap=parseFloat(style.columnGap||style.gap)||0;
        const widths=[...row.children].map(child=>child.getBoundingClientRect().width).filter(width=>width>0);
        const required=widths.reduce((sum,width)=>sum+width,0)+gap*Math.max(0,widths.length-1);
        return required<=row.getBoundingClientRect().width+1;
      };
      // Collapse wide controls first on every practice toolbar.
      const order=['fretboard','root','note','context','quality'];
      for(const type of order){
        if(fits())break;
        groups.filter(g=>g.dataset.controlGroup===type).forEach(g=>g.classList.add('is-select'));
      }
    });
  }
  let controlsRefreshFrame=0;
  const scheduleControlsRefresh=()=>{if(controlsRefreshFrame)return;controlsRefreshFrame=requestAnimationFrame(()=>{controlsRefreshFrame=0;refreshAllSelects()})};
  const panelWidths=new WeakMap();
  const adaptiveObserver=new ResizeObserver(entries=>{
    let changed=false;
    for(const entry of entries){const width=entry.contentRect.width,previous=panelWidths.get(entry.target);if(previous===undefined||Math.abs(width-previous)>.5){panelWidths.set(entry.target,width);changed=true}}
    if(changed)scheduleControlsRefresh();
  });
  $$('.control-panel').forEach(el=>adaptiveObserver.observe(el));
  window.addEventListener('resize',scheduleControlsRefresh);

  const rhythmSession=RhythmSession.create();
  const routineSession=RoutineSession.create({
    engine,refreshControls:refreshAllSelects,pulseCount,
    renderBoard:(...args)=>RoutineRenderer.render(...args,{appearance,renderCore:renderFretboardCore,svgEl})
  });

  $$('[data-go]').forEach(b=>b.addEventListener('click',event=>{
    if(b.tagName==='A'&&!window.FretboardNavigation.canHandle(event))return;
    event.preventDefault();go(b.dataset.go,{userGesture:event.isTrusted});
  }));

  // Build instrument-dependent controls from the active profile.
  const fretHost=$('#fretCountControls .control-options');if(fretHost){fretHost.innerHTML='';engine.fretOptions.forEach(f=>{const b=document.createElement('button');b.type='button';b.dataset.frets=String(f);b.textContent=`${f} FT`;fretHost.appendChild(b)});}
  NOTES.forEach(n=>{const b=document.createElement('button');b.textContent=window.FretboardI18n?.note(n)||n;b.dataset.root=n;if(n===state.root)b.classList.add('active');$('#rootControls').appendChild(b)});
   $$('#qualityControls button[data-quality]').forEach(b=>b.classList.toggle('active',b.dataset.quality===state.quality));
  $('#rootControls').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(!canSelectRoot(b.dataset.root)){premium.open();return}state.root=b.dataset.root;$$('#rootControls button').forEach(x=>x.classList.toggle('active',x===b));renderFeature(true)});
  $('#qualityControls').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(!access.allows('quality',b.dataset.quality)){premium.open();return}state.quality=b.dataset.quality;$$('#qualityControls button').forEach(x=>x.classList.toggle('active',x===b));renderFeature(true)});
  $('#fretCountControls').addEventListener('click',e=>{const b=e.target.closest('button[data-frets]');if(!b)return;state.maxFret=Number(b.dataset.frets);state.fretManual=true;renderFeature()});
  $('#featurePositionButtons').addEventListener('click',e=>{const b=e.target.closest('button[data-value]');if(!b)return;if(state.screen==='pentatonic'&&!access.allows('position',b.dataset.value)){premium.open();return}settings[state.screen]=b.dataset.value;renderFeature(true)});
  let resizeRenderFrame=0;
  window.addEventListener('resize',()=>{
    if(resizeRenderFrame)return;
    resizeRenderFrame=requestAnimationFrame(()=>{
      resizeRenderFrame=0;
      if(!state.fretManual)state.maxFret=defaultFretCount();
      if(!state.mapFretManual)state.mapMaxFret=defaultFretCount();
      if(state.screen==='routine')routineSession.resize();
      if(Object.hasOwn(features,state.screen))renderFeature();
      if(state.screen==='fretmap')renderFretboardMap();
      if(state.screen==='circle')renderCircle();
      if(state.screen==='keyfinder')keyFinder?.resize();
      if(state.screen==='quiz')renderQuizBoard();
    });
  });

  $$('#mapFretControls button[data-map-frets]').forEach(b=>b.addEventListener('click',()=>{state.mapMaxFret=Number(b.dataset.mapFrets);state.mapFretManual=true;renderFretboardMap()}));
  // Feature legend: tap a degree to isolate it; tap the active pill again to show everything.
  $('.feature-legend')?.addEventListener('click',e=>{
    const b=e.target.closest('[data-degree-filter]');if(!b||b.classList.contains('legend-muted'))return;
    const next=b.dataset.degreeFilter;state.degreeFilter=state.degreeFilter===next?'all':next;renderFeature(true);
  });

  // Fretboard Map: all notes by default, or isolate one pitch class while learning it.
  NOTES.forEach(n=>{const b=document.createElement('button');b.type='button';b.textContent=window.FretboardI18n?.note(n)||n;b.dataset.mapNote=n;b.classList.add('neck-note-pill');b.style.setProperty('--note-color',FretboardMap.DEFAULT_COLORS[n]);$('#mapNoteControls')?.appendChild(b)});
  $('#mapNoteControls')?.addEventListener('click',e=>{const b=e.target.closest('button[data-map-note]');if(!b)return;if(!access.allows('mapNote',b.dataset.mapNote)){premium.open();return}state.mapNote=b.dataset.mapNote;renderFretboardMap(true)});
  $$('#rootControls button').forEach(b=>premium.mark(b,'root',b.dataset.root));
  $$('#qualityControls button').forEach(b=>premium.mark(b,'quality',b.dataset.quality));
  $$('#mapNoteControls button').forEach(b=>premium.mark(b,'mapNote',b.dataset.mapNote));
  premium.mark($('#circlePrevious'),'circle');premium.mark($('#circleNext'),'circle');
  requestAnimationFrame(refreshAllSelects);
  function renderFretboardMap(animate=false){
    requestAnimationFrame(refreshAllSelects);
    const svg=$('#mapFretboard');if(!svg)return;
    const maxFret=Math.min(engine.maxFret,state.mapMaxFret);
    $$('#mapFretControls button[data-map-frets]').forEach(b=>b.classList.toggle('active',Number(b.dataset.mapFrets)===maxFret));
    $$('#mapNoteControls button[data-map-note]').forEach(b=>{const on=b.dataset.mapNote===state.mapNote;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
    FretboardAnimation.transition(svg,{mode:'fretmap',pitch:PC[state.mapNote]??null,selection:state.mapNote,maxFret},animate,()=>{
      FretboardMap.render({svg,engine,appearance,maxFret,selectedNote:state.mapNote,allowedNotes:access.notes,renderCore:renderFretboardCore,noteName});
    });
  }

  let circleHarmony;
  $('#circlePrevious').addEventListener('click',()=>selectCircleKey(state.circleKey-1));
  $('#circleNext').addEventListener('click',()=>selectCircleKey(state.circleKey+1));
  function selectCircleKey(index){if(!access.allows('circle')){premium.open();return}state.circleKey=((index%12)+12)%12;renderCircle()}
  function renderCircle(){
    const wheel=$('#circleWheel');if(!wheel)return;
    const key=CircleOfFifths.getKey(state.circleKey);
    const i18n=window.FretboardI18n;
    for(const [selector,offset,label] of [['#circlePrevious',-1,'Previous key'],['#circleNext',1,'Next key']]){
      const button=$(selector),neighbor=CircleOfFifths.getKey(key.index+offset);
      button.textContent=i18n?.note(neighbor.name)||neighbor.name;
      button.setAttribute('aria-label',(i18n?.text(label)||label)+' · '+(i18n?.keyName(neighbor.name,'major')||neighbor.name+' major'));
    }
    CircleRenderer.render({svg:wheel,selected:state.circleKey,onSelect:selectCircleKey,interactive:access.allows('circle')});
    circleHarmony ??= CircleHarmony.create($('#circleHarmony'),{instrument,selectKey:selectCircleKey,svgEl});
    circleHarmony.setKey(key);
  }


  const noteAt=(stringIndex,fret)=>engine.noteAt(stringIndex,fret);
  function degreeFor(pc){return MusicTheory.degreeFor(pc,rootPC(),state.quality)}
  function pentaPCs(){return MusicTheory.pentatonicPCs(rootPC(),state.quality)}
  function updateFeatureLegend(){
    $$('.feature-legend [data-degree-filter]').forEach(button=>{
      const degree=button.dataset.degreeFilter,pill=button.querySelector('.legend');
      const pc={root:rootPC(),third:thirdPC(),fourth:mod(rootPC()+5),fifth:fifthPC(),seventh:mod(rootPC()+(state.quality==='minor'?10:11))}[degree];
      pill.classList.add('neck-note-pill');pill.style.setProperty('--note-color',FretboardAppearance.DEGREE_COLORS[degree]);
      appearance.pill(pill,noteName(pc));button.setAttribute('aria-label',`${button.querySelector('small').textContent}: ${window.FretboardI18n?.note(noteName(pc))||noteName(pc)}`);
    });
    const fourth=$('#legendFourth'),seventh=$('#legendSeventh');
    if(!fourth||!seventh)return;
    const showFourth=state.screen==='pentatonic'&&state.quality==='minor';
    const showSeventh=showFourth||(state.screen==='arpeggios'&&featureValue()==='7th');
    fourth.classList.toggle('legend-muted',!showFourth);
    seventh.classList.toggle('legend-muted',!showSeventh);
    if((state.degreeFilter==='fourth'&&!showFourth)||(state.degreeFilter==='seventh'&&!showSeventh))state.degreeFilter='all';
  }
  function updateDegreeFilterUI(){
    $$('.feature-legend [data-degree-filter]').forEach(b=>{const on=state.degreeFilter===b.dataset.degreeFilter;const filtered=state.degreeFilter!=='all';b.classList.toggle('active',on);b.classList.toggle('filter-dimmed',filtered&&!on);b.setAttribute('aria-pressed',String(on))});
  }
  function portrait(){return matchMedia('(max-width:1199px) and (orientation:portrait)').matches}
  function svgEl(tag,attrs={},text=''){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));if(text)e.textContent=text;return e}
  const appearance=FretboardAppearance.create({svgEl,stringCount:STRING_COUNT,instrument});
  const {surface:premiumSurface,fret:premiumFret,string:premiumString}=appearance;


  // Each screen draws its overlays on the same instrument geometry.
  function renderFretboardCore(svg,{prefix,maxFret,onSurface,fretOffset=0}={}){
    const stage=svg.parentElement;
    const stageRatio=stage.classList.contains('full-width-board')&&stage.clientHeight?stage.clientWidth/stage.clientHeight:0;
    const layout=FretboardLayout.create({portrait:portrait(),stringCount:STRING_COUNT,maxFret,stageRatio});
    const {isP,W,H,fretStart,fretEnd,fretPos,stringPos}=layout;
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML='';
    svg.dataset.noteRadius=String(Math.min(isP?26:24,(fretPos(1)-fretPos(0)-20)/2));
    const visualStringPos=s=>stringPos(engine.visualStringIndex(s,isP));
    premiumSurface(svg,isP,W,H,prefix,fretStart);
    const geometry={isP,W,H,fretPos,visualStringPos,maxFret};
    onSurface?.(geometry);
    for(let f=0;f<=maxFret;f++){
      const p=fretPos(f),isNut=f===0&&fretOffset===0;premiumFret(svg,isP,p,W,H,isNut,prefix);
      const actualFret=fretOffset===0?f:(fretOffset+f-1);
      if(fretOffset===0||f>0){
        const lp=f===0?FretboardLayout.OPEN_CENTER:(fretPos(f-1)+fretPos(f))/2;
        const landmark=[3,5,7,9,12,15,17,19,21].includes(actualFret);
        svg.append(svgEl('text',{x:isP?22:lp,y:isP?lp:42,fill:landmark?'#f5edff':'#b5b8cf','font-size':24,'font-weight':landmark?800:500,'text-anchor':'middle','dominant-baseline':'central','data-fret-label':actualFret},String(actualFret)));
      }
    }
    // Standard markers: singles are centred between D/G. At fret 12, the two markers
    // are centred in the neighbouring string lanes: A/D and G/B.
    const centerBetween=(a,b)=>(visualStringPos(a)+visualStringPos(b))/2;
    const middleLo=Math.max(0,Math.floor((STRING_COUNT-1)/2)),middleHi=Math.min(STRING_COUNT-1,Math.ceil((STRING_COUNT-1)/2));
    const singleInlayCenter=centerBetween(middleLo,middleHi);
    const drawInlay=(f,cross)=>{
      const p=(fretPos(f-1)+fretPos(f))/2;
      appearance.inlay(svg,{x:isP?cross:p,y:isP?p:cross,fret:fretOffset===0?f:fretOffset+f-1});
    };
    [3,5,7,9,12,15,17,19,21].filter(actual=>actual>=fretOffset&&actual<=(fretOffset===0?maxFret:fretOffset+maxFret-1)).forEach(actual=>{
      const f=fretOffset===0?actual:(actual-fretOffset+1);
      if(actual===12){
        const upperA=Math.max(0,Math.floor((STRING_COUNT-1)*.25)),upperB=Math.min(STRING_COUNT-1,upperA+1);
        const lowerA=Math.max(0,Math.ceil((STRING_COUNT-1)*.75)-1),lowerB=Math.min(STRING_COUNT-1,lowerA+1);
        drawInlay(f,centerBetween(upperA,upperB));
        drawInlay(f,centerBetween(lowerA,lowerB));
      }else drawInlay(f,singleInlayCenter);
    });
    tuning.forEach((st,s)=>{
      const p=visualStringPos(s);
      premiumString(svg,isP,p,fretStart,fretEnd,s,prefix);
      appearance.tuning(svg,{x:isP?p:35,y:isP?35:p,label:st.name,string:s});
    });
    return geometry;
  }

  function triadShapes(){return TriadEngine.findShapes({engine,rootPC:rootPC(),quality:state.quality,maxFret:state.maxFret,set:featureValue()})}

  function chordShapes(){
    const system=instrument.chords||instrument.caged;if(!system)return[];
    return ChordEngine.templateShapes({engine,templates:system.templates,anchors:system.anchors,order:system.order,shape:featureValue(),rootPC:rootPC(),quality:state.quality,maxFret:featureValue()==='all'?state.maxFret:engine.maxFret});
  }

  function arpeggioShapes(){
    const selected=featureValue(),type=selected==='7th'?(state.quality==='minor'?'min7':'maj7'):(state.quality==='minor'?'minor':'major');
    const notes=ArpeggioEngine.occurrences({engine,rootPC:rootPC(),type,maxFret:state.maxFret});
    return [{shape:type,notes}];
  }
  function featureShapes(){
    if(usesTriadVoicings())return triadShapes();
    if(state.screen==='arpeggios')return arpeggioShapes();
    return chordShapes();
  }
  function renderContextControls(){
    const label=$('#featurePositionLabel'),wrap=$('#featurePositionButtons');
    const feature=features[state.screen];
    label.textContent=feature.control;
    const current=featureValue();
    wrap.innerHTML='';feature.options.forEach(v=>{const b=document.createElement('button');b.type='button';b.dataset.value=v;b.textContent=v==='all'?'ALL':(window.FretboardI18n?.music(v)||v);b.classList.toggle('active',v===current);if(state.screen==='pentatonic')premium.mark(b,'position',v);wrap.appendChild(b)});
  }

  function renderFeature(animate=false){
    requestAnimationFrame(refreshAllSelects);
    $$('#rootControls button').forEach(b=>{b.classList.toggle('active',b.dataset.root===state.root);premium.mark(b,state.screen==='pentatonic'&&b.dataset.root===detectedPentaRoot?'keyFinder':'root',b.dataset.root)});
    $$('#qualityControls button[data-quality]').forEach(b=>b.classList.toggle('active',b.dataset.quality===state.quality));
    const title=state.root+' '+state.quality.toUpperCase();
    $('#featureTitle').textContent=title;
    const screen=state.screen;
    const label=features[screen].label;
    $('#featureFormula').textContent=label;
    $('#featureSetupTitle').textContent=label;
    $$('#fretCountControls button').forEach(b=>b.classList.toggle('active',Number(b.dataset.frets)===state.maxFret));
    renderContextControls();updateFeatureLegend();updateDegreeFilterUI();
    if(screen==='pentatonic')$('#featureHint').textContent=featureValue()==='all'?'All connected positions are visible. Select one to isolate it.':`Position ${featureValue()} · Select another position to explore the neck.`;
    else if(usesTriadVoicings()){const groups=Object.keys(instrument.triadSets||{});$('#featureHint').textContent=featureValue()==='all'?`All close-voicing triads across ${groups.join(', ')}.`:`All root, 1st and 2nd inversion triads on ${featureValue()}.`;}
    else if(screen==='caged'||screen==='chords'){const label=(instrument.chords||instrument.caged)?.systemLabel||'chord';$('#featureHint').textContent=featureValue()==='all'?`All available ${label} shapes across the fretboard.`:`${featureValue()} ${label} shape across the fretboard.`;}
    else if(screen==='arpeggios')$('#featureHint').textContent='Chord tones across the full visible fretboard.';
    const svg=$('#featureFretboard');
    FretboardAnimation.transition(svg,{mode:screen,pitch:screen==='pentatonic'?pentaAnchorFret():rootPC(),root:state.root,quality:state.quality,selection:featureValue(),filter:state.degreeFilter,maxFret:state.maxFret},animate,()=>renderFeatureBoard(svg));
  }

  const DEGREE_COLORS=FretboardAppearance.DEGREE_COLORS;
  const PENTA_POSITION_COLORS=PentatonicRenderer.positionColors();
  function fretCenter(fret,fretPos){return FretboardLayout.fretCenter(fret,fretPos)}
  function pentaAnchorFret(){
    const anchorQuality=state.quality==='minor'?rootPC():mod(rootPC()-3),anchorString=instrument.pentatonic?.anchorCourse||0;
    return mod(anchorQuality-tuning[anchorString].pc);
  }
  function visiblePentaPairs(maxFret,selected=featureValue()){return PentatonicRenderer.visiblePairs({profile:instrument,anchor:pentaAnchorFret(),maxFret,selected})}
  function renderPentaSegments(svg,{isP,fretPos,visualStringPos,maxFret}){PentatonicRenderer.renderSegments({svg,windows:visiblePentaPairs(maxFret),colors:PENTA_POSITION_COLORS,stringCount:STRING_COUNT,isPortrait:isP,fretPos,stringPos:visualStringPos,maxFret,fretCenter,svgEl})}
  const positionGuideObserver=new ResizeObserver(()=>PentatonicRenderer.resizeGuides($('#featureFretboard')));
  positionGuideObserver.observe($('#featureFretboard').parentElement);
  function renderFeatureBoard(svg){
    const maxFret=Math.min(engine.maxFret,state.maxFret);
    const pentatonic=state.screen==='pentatonic';
    const shapes=pentatonic?[]:featureShapes();
    // Some movable shapes cross fret 12 (e.g. a C major D shape). Keep the
    // chosen number of frets and shift the window to fit the first complete voicing.
    const endFret=Math.max(maxFret,shapes[0]?.max||0);
    const startFret=endFret>maxFret?endFret-maxFret+1:0;
    const {localFret}=FretboardLayout.fretWindow(startFret,endFret);
    svg.classList.toggle('has-position-guides',pentatonic);
    const core=renderFretboardCore(svg,{prefix:'feature',maxFret,fretOffset:startFret,onSurface:pentatonic?ctx=>renderPentaSegments(svg,ctx):null});
    const {isP,fretPos,visualStringPos}=core;
    if(pentatonic)PentatonicRenderer.renderGuides({svg,windows:visiblePentaPairs(maxFret,'all'),selected:featureValue(),colors:PENTA_POSITION_COLORS,layout:core,svgEl});
    const visibleKeys=pentatonic?null:new Set(shapes.filter(shape=>shape.max===undefined||(shape.min>=startFret&&shape.max<=endFret)).flatMap(shape=>shape.notes.map(n=>n.string+':'+n.fret)));
    const pairs=pentatonic?visiblePentaPairs(maxFret):[];
    const scale=pentatonic?new Set(pentaPCs()):null;
    for(let s=0;s<STRING_COUNT;s++)for(let f=startFret;f<=endFret;f++){
      const pc=noteAt(s,f);
      if(pentatonic&&(!scale.has(pc)||!pairs.some(window=>window.pairs[s].includes(f))))continue;
      if(visibleKeys&&!visibleKeys.has(s+':'+f))continue;
      const centerF=fretCenter(localFret(f),fretPos),centerS=visualStringPos(s),x=isP?centerS:centerF,y=isP?centerF:centerS;
      const d=degreeFor(pc);if(!d)continue;if(state.degreeFilter!=='all'&&d!==state.degreeFilter)continue;
      const degreeColor=DEGREE_COLORS[d]||'#52606b';
      appearance.note(svg,{x,y,isP,color:degreeColor,label:noteName(pc),target:d==='root',attrs:{'data-string':s,'data-fret':f,'data-degree':d}});
    }
  }

  const QUIZ_DURATION_MS=product.quiz?.durationMs??QuizEngine.DURATION_MS,QUIZ_BASE_POINTS=product.quiz?.basePoints??QuizEngine.BASE_POINTS,QUIZ_SCORE_TABLE=product.quiz?.scoreTable??QuizEngine.DEFAULT_SCORE_TABLE,QUIZ_MAX_MULTIPLIER=product.quiz?.maxMultiplier??QuizEngine.MAX_MULTIPLIER,QUIZ_MAX_FRET=product.quiz?.maxFret??15;
  const quizSeconds=()=>Math.round(QUIZ_DURATION_MS/1000);
  const QUIZ_RANKS=product.ranks||[];
  function pickQuizWindow(correct=0){return QuizEngine.progressionWindow(correct,QUIZ_MAX_FRET)}
  function quizRank(score){
    return QuizEngine.rankFor(score,QUIZ_RANKS);
  }
  let rankLadderReturn='score';
  function resetQuizHud(){
    $('#scoreCount').textContent='0';$('#comboCount').textContent='1';$('#liveRank').textContent='—';$('#quizTime').textContent=(QUIZ_DURATION_MS/1000).toFixed(1);
    const meter=$('#rankProgress');if(meter)meter.style.width='0%';
    $('.hud-time')?.classList.remove('time-warning','time-critical');$('.quiz-hud')?.classList.remove('hud-hot','hud-on-fire');
  }
  function prepareQuiz(){
    if(state.quiz?.timer)clearInterval(state.quiz.timer);
    state.quiz={correct:0,multiplier:1,score:0,current:null,locked:true,inputEnabledAt:Infinity,questionId:0,timer:null,endsAt:null,finished:false};
    state.quizReveal=null;resetQuizHud();
    $('#quizChord').textContent=FretboardI18n.text('READY?');$('#quizPrompt').innerHTML='Find the <strong>NOTE</strong>';$('#quizFeedback').textContent='The clock starts when you press START QUIZ.';
    const board=$('#quizFretboard');if(board)board.replaceChildren();
    showQuizIntro();
  }
  function showQuizIntro(){
    rankLadderReturn='intro';
    $('#quizResultView').hidden=true;$('#rankLadderView').hidden=true;$('#quizIntroView').hidden=false;
    $('#resultModal').classList.add('show');$('#resultModal').setAttribute('aria-hidden','false');
  }
  function startQuiz(){
    if(state.quiz?.timer)clearInterval(state.quiz.timer);
    const now=performance.now();
    state.quiz={correct:0,multiplier:1,score:0,current:null,locked:false,inputEnabledAt:0,questionId:0,timer:null,endsAt:now+QUIZ_DURATION_MS,finished:false};
    state.quizReveal=null;resetQuizHud();$('#resultModal').classList.remove('show');$('#resultModal').setAttribute('aria-hidden','true');
    $('#quizIntroView').hidden=true;$('#rankLadderView').hidden=true;$('#quizResultView').hidden=false;
    nextQuestion();updateQuizTimer();state.quiz.timer=setInterval(updateQuizTimer,100);
  }
  function randomQuestion(multiplier=1){
    const root=NOTES[Math.floor(Math.random()*NOTES.length)];
    let target='root';
    if(multiplier>=3){const weights=multiplier===3?[['root',60],['fifth',30],['third',10]]:multiplier===4?[['root',40],['fifth',35],['third',25]]:[['root',34],['fifth',33],['third',33]];let r=Math.random()*weights.reduce((n,x)=>n+x[1],0);for(const [name,w] of weights){r-=w;if(r<=0){target=name;break}}}
    const quality=target==='third'?(Math.random()<.5?'major':'minor'):null;
    return{root,quality,target}
  }
  function targetPC(q){return QuizEngine.targetPC({rootPC:PC[q.root],quality:q.quality,target:q.target,mod})}
  function nextQuestion(){
    const qz=state.quiz;if(!qz||qz.finished)return;if(performance.now()>=qz.endsAt){finishQuiz();return}
    const questionMultiplier=Math.max(1,Math.min(QUIZ_MAX_MULTIPLIER,Number(qz.multiplier)||1));
    qz.current=randomQuestion(questionMultiplier);
    qz.current.window=pickQuizWindow(qz.correct);qz.questionId++;qz.locked=false;qz.inputEnabledAt=performance.now()+120;
    const chordEl=$('#quizChord');chordEl.textContent=FretboardI18n.keyName(qz.current.root,qz.current.quality);
    const lab=qz.current.target==='root'?'ROOT':qz.current.target==='third'?(qz.current.quality==='minor'?'♭3RD':'3RD'):'5TH';
    $('#quizPrompt').innerHTML=`Find the <strong>${lab}</strong>`;const targetEl=$('#quizPrompt strong');
    [chordEl,targetEl].forEach(el=>{if(!el)return;el.classList.remove('quiz-target-change');void el.offsetWidth;el.classList.add('quiz-target-change')});
    $('#quizFeedback').textContent=`Frets ${qz.current.window[0]}–${qz.current.window[1]} • Touch any correct occurrence.`;
    updateQuizStats();renderQuizBoard();
  }
  function updateQuizTimer(){
    const qz=state.quiz;if(!qz||qz.finished)return;const remaining=Math.max(0,qz.endsAt-performance.now()),n=$('#quizTime');
    if(n)n.textContent=(remaining/1000).toFixed(1);const timeCell=$('.hud-time');timeCell?.classList.toggle('time-warning',remaining<=10000&&remaining>0);timeCell?.classList.toggle('time-critical',remaining<=5000&&remaining>0);
    if(remaining<=0)finishQuiz();
  }
  function animateHud(el,cls,duration=650){if(!el)return;el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);return setTimeout(()=>el.classList.remove(cls),duration)}
  const countPulses=new WeakMap();
  function pulseCount(el){
    if(!el)return;
    clearTimeout(countPulses.get(el));
    countPulses.set(el,animateHud(el,'hud-score-pop',520));
  }
  function animateScore(el,from,to){if(!el)return;const safeFrom=Math.min(from,to),token=String((Number(el.dataset.scoreAnim)||0)+1);el.dataset.scoreAnim=token;const start=performance.now(),duration=460;function tick(now){if(el.dataset.scoreAnim!==token)return;const t=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-t,3),v=Math.max(safeFrom,Math.round(safeFrom+(to-safeFrom)*ease));el.textContent=v.toLocaleString(window.FretboardI18n?.locale||'en-US');if(t<1)requestAnimationFrame(tick);else el.textContent=to.toLocaleString(window.FretboardI18n?.locale||'en-US')}requestAnimationFrame(tick)}
  function quizRankProgress(score){if(score<=0)return 0;const current=quizRank(score);const idx=QUIZ_RANKS.findIndex(r=>r[2]===current.rank);if(idx<=0)return 100;const next=QUIZ_RANKS[idx-1][0],floor=current.min;return Math.max(0,Math.min(100,((score-floor)/(next-floor))*100))}
  function updateQuizStats({scoreGain=0,rankChanged=false,multiplierChanged=false,previousScore=null,error=false}={}){
    if(!state.quiz)return;const qz=state.quiz;
    const score=$('#scoreCount'),combo=$('#comboCount'),rank=$('#liveRank'),meter=$('#rankProgress'),hud=$('.quiz-hud');
    if(score){if(scoreGain&&previousScore!==null)animateScore(score,previousScore,qz.score);else score.textContent=qz.score.toLocaleString(window.FretboardI18n?.locale||'en-US')}if(combo)combo.textContent=qz.multiplier;
    const r=qz.score>0?quizRank(qz.score):null;if(rank)rank.textContent=r?`${r.emoji} ${r.rank}`:'—';if(meter)meter.style.width=`${quizRankProgress(qz.score)}%`;
    if(scoreGain){const gain=$('#scoreGain');if(gain){gain.textContent=`+${scoreGain.toLocaleString(window.FretboardI18n?.locale||'en-US')}`;animateHud(gain,'hud-gain-pop',720)}pulseCount(score)}
    if(multiplierChanged){animateHud($('#comboWrap'),error?'hud-combo-break':'hud-flip',620);animateHud($('.hud-combo'),error?'hud-cell-break':'hud-cell-charge',620)}
    if(rankChanged){animateHud($('.hud-rank'),'hud-rank-card-up',900);animateHud(rank,'hud-rank-up',900);animateHud(hud,'hud-rank-flash',900)}
    hud?.classList.toggle('hud-hot',qz.multiplier===4);hud?.classList.toggle('hud-on-fire',qz.multiplier>=5);
  }
  function renderQuizBoard(){
    const question=state.quiz?.current;
    if(!question)return;
    const svg=$('#quizFretboard');
    const [startFret,endFret]=question.window||[0,6],hasOpen=startFret===0;
    const {maxFret:localMax,localFret:localForFret}=FretboardLayout.fretWindow(startFret,endFret);
    const {isP,fretPos,visualStringPos}=renderFretboardCore(svg,{prefix:'quiz',maxFret:localMax,fretOffset:startFret});
    const defs=svg.querySelector('defs');const glow=svgEl('filter',{id:'qglow',x:'-50%',y:'-50%',width:'200%',height:'200%'});glow.append(svgEl('feGaussianBlur',{stdDeviation:'6',result:'b'}));const merge=svgEl('feMerge');merge.append(svgEl('feMergeNode',{in:'b'}),svgEl('feMergeNode',{in:'SourceGraphic'}));glow.append(merge);defs?.append(glow);
    const fretBounds=f=>{
      if(hasOpen&&f===0){const center=FretboardLayout.OPEN_CENTER;return[center-28,center+28]}
      const local=localForFret(f);return[fretPos(local-1),fretPos(local)];
    };
    const stringBounds=s=>{
      const center=visualStringPos(s),prev=s>0?visualStringPos(s-1):null,next=s<STRING_COUNT-1?visualStringPos(s+1):null;
      const a=prev===null?center-(next-center)/2:(center+prev)/2,b=next===null?center+(center-prev)/2:(center+next)/2;
      return[Math.min(a,b),Math.max(a,b)];
    };
    // Quiz-only interaction layer: each hit zone covers the full string lane between two frets.
    // Fretboard features and Map continue to use the shared core without this overlay.
    for(let s=0;s<STRING_COUNT;s++)for(let f=startFret;f<=endFret;f++){
      const [fa,fb]=fretBounds(f),[sa,sb]=stringBounds(s),centerF=(fa+fb)/2,centerS=visualStringPos(s),x=isP?centerS:centerF,y=isP?centerF:centerS;
      const hit=isP
        ?svgEl('rect',{x:sa,y:fa,width:sb-sa,height:fb-fa,rx:7,class:'quiz-hit-zone',fill:'transparent','data-string':s,'data-fret':f})
        :svgEl('rect',{x:fa,y:sa,width:fb-fa,height:sb-sa,rx:7,class:'quiz-hit-zone',fill:'transparent','data-string':s,'data-fret':f});
      const reveal=state.quizReveal,isCorrectReveal=reveal&&reveal.string===s&&reveal.fret===f;
      if(isCorrectReveal)hit.classList.add('quiz-hit-correct');
      svg.append(hit);
      if(isCorrectReveal){
        const scoreX=isP?Math.min(sb-4,x+Math.max(25,(sb-sa)*.28)):x,scoreY=isP?y-30:Math.max(sa+12,y-22);
        svg.append(svgEl('text',{x:scoreX,y:scoreY,class:'quiz-hit-score','font-size':isP?18:15},`+${reveal.gain.toLocaleString(window.FretboardI18n?.locale||'en-US')}`));
      }
    }
    const renderedQuestionId=state.quiz?.questionId;svg.onclick=e=>{const qz=state.quiz,c=e.target.closest('.quiz-hit-zone[data-string]');if(!qz||!c||qz.locked||qz.questionId!==renderedQuestionId||performance.now()<qz.inputEnabledAt)return;answerQuiz(+c.dataset.string,+c.dataset.fret,c,renderedQuestionId)};
  }
  function answerQuiz(s,f,node,questionId){
    const qz=state.quiz;if(!qz||qz.finished||qz.locked||qz.questionId!==questionId||performance.now()<qz.inputEnabledAt)return;if(performance.now()>=qz.endsAt){finishQuiz();return}const q=qz.current,pc=noteAt(s,f);
    if(pc===targetPC(q)){
      qz.locked=true;qz.correct++;const oldRank=qz.score>0?quizRank(qz.score).rank:null,usedMultiplier=qz.multiplier,gain=QuizEngine.scoreGain(usedMultiplier,QUIZ_BASE_POINTS,QUIZ_SCORE_TABLE),previousScore=qz.score;qz.score+=gain;
      const oldMultiplier=qz.multiplier;qz.multiplier=Math.min(QUIZ_MAX_MULTIPLIER,qz.multiplier+1);const newRank=quizRank(qz.score).rank;
      state.quizReveal={string:s,fret:f,gain};$('#quizFeedback').textContent=`Correct — ${noteName(pc)} • +${gain.toLocaleString(window.FretboardI18n?.locale||'en-US')} pts`;
      renderQuizBoard();updateQuizStats({scoreGain:gain,rankChanged:newRank!==oldRank,multiplierChanged:qz.multiplier!==oldMultiplier,previousScore});
      setTimeout(()=>{if(!state.quiz||state.quiz!==qz||qz.finished)return;state.quizReveal=null;nextQuestion()},250);
    }else{
      const changed=qz.multiplier!==1;qz.multiplier=1;node.classList.add('quiz-hit-error');$('#quizFeedback').textContent='Not this one — try again.';updateQuizStats({multiplierChanged:changed,error:true});
      setTimeout(()=>{if(node.isConnected)node.classList.remove('quiz-hit-error')},280);
    }
  }
  function renderRankLadder(preview=false){
    const qz=state.quiz||{score:0,correct:0},current=quizRank(qz.score),currentIndex=QUIZ_RANKS.findIndex(r=>r[2]===current.rank),list=$('#rankLadderList'),summary=$('#rankLadderSummary');
    if(!list||!summary||currentIndex<0)return;
    summary.hidden=preview;summary.innerHTML=preview?'':`<span>YOUR RANK</span><strong>${qz.score.toLocaleString(window.FretboardI18n?.locale||'en-US')} PTS</strong><b>${current.emoji} ${current.rank}</b><em>${qz.correct.toLocaleString(window.FretboardI18n?.locale||'en-US')} CORRECT ANSWERS</em>`;
    list.innerHTML='';
    QUIZ_RANKS.forEach((row,index)=>{
      const item=document.createElement('div');item.className=`rank-ladder-item${!preview&&index===currentIndex?' is-current':''}`;item.setAttribute('role','listitem');
      const position=index+1,threshold=row[0].toLocaleString(window.FretboardI18n?.locale||'en-US');
      item.innerHTML=`<span class="rank-ladder-position">${String(position).padStart(2,'0')}</span><span class="rank-ladder-name"><b>${row[1]} ${row[2]}</b></span><span class="rank-ladder-threshold">${threshold}</span>`;
      list.append(item);
    });
    requestAnimationFrame(()=>{if(preview){list.scrollTop=0;return}const currentRow=list.querySelector('.is-current');if(currentRow)currentRow.scrollIntoView({block:'center',behavior:'auto'})});
  }
  function showRankLadder(from='score'){rankLadderReturn=from;const preview=from==='intro';renderRankLadder(preview);$('#quizIntroView').hidden=true;$('#quizResultView').hidden=true;$('#rankLadderView').hidden=false;const kicker=$('#rankLadderKicker');if(kicker)kicker.textContent=preview?'THE ROAD TO VIRTUOSO':'YOUR PLACE ON THE NECK';const back=$('#backToScore');if(back)back.textContent=preview?'← BACK':'← BACK TO MY SCORE'}
  function showScoreResult(){rankLadderReturn='score';$('#quizIntroView').hidden=true;$('#rankLadderView').hidden=true;$('#quizResultView').hidden=false}
  function backFromRankLadder(){if(rankLadderReturn==='intro')showQuizIntro();else showScoreResult()}
  function finishQuiz(){
    const qz=state.quiz;if(!qz||qz.finished)return;qz.finished=true;qz.locked=true;if(qz.timer){clearInterval(qz.timer);qz.timer=null}state.quizReveal=null;const time=$('#quizTime');if(time)time.textContent='0.0';const {emoji,rank,copy}=quizRank(qz.score);
    $('#resultRank').textContent=`${emoji} ${rank}`;$('#resultScore').textContent=qz.score.toLocaleString(window.FretboardI18n?.locale||'en-US');
    $('#resultCopy').textContent=`${copy} ${qz.correct} ${qz.correct===1?'correct answer':'correct answers'} in ${quizSeconds()} seconds.`;
    rankLadderReturn='score';showScoreResult();$('#resultModal').classList.add('show');$('#resultModal').setAttribute('aria-hidden','false');
  }
  function exitQuizToHome(){
    go('home');
    $('#home [data-go="quiz"]')?.focus();
  }
  $('#startQuizButton')?.addEventListener('click',startQuiz);
  $('#introRankLadder')?.addEventListener('click',()=>showRankLadder('intro'));
  $('#replayQuiz').addEventListener('click',startQuiz);
  $('#viewRankLadder')?.addEventListener('click',()=>showRankLadder('score'));
  $('#backToScore')?.addEventListener('click',backFromRankLadder);
  FretboardModal.bindDismiss($('#resultModal'),exitQuizToHome);
  $('#introBackHome')?.addEventListener('click',exitQuizToHome);
  $('#resultBackHome')?.addEventListener('click',exitQuizToHome);
  $('#shareScore').addEventListener('click',async()=>{const qz=state.quiz||{score:0,correct:0},{emoji,rank}=quizRank(qz.score);const text=`${emoji} I reached ${rank} with ${qz.score.toLocaleString(window.FretboardI18n?.locale||'en-US')} points and ${qz.correct} correct answers in ${quizSeconds()} seconds on ${product.name} ${product.shareEmoji||''}\nCan you beat my score? Try the free fretboard quiz!`,url=window.FretboardNavigation.publicURL('quiz');try{const localized=window.FretboardI18n?.text(text)||text;if(navigator.share)await navigator.share({title:product.name,text:localized,url});else{await navigator.clipboard.writeText(`${localized}\n${url}`);const shareLabel=$('#shareScore span');if(shareLabel){shareLabel.textContent='COPIED!';setTimeout(()=>shareLabel.textContent='SHARE MY SCORE',1400)}}}catch{}});
  // Key Finder uses the same instrument engine, geometry and note appearance as Penta.
  if($('#keyfinder'))keyFinder=KeyFinder.create({
    renderBoard(svg,key){
      const maxFret=Math.min(engine.maxFret,12);
      FretboardAnimation.transition(svg,{mode:'keyfinder',pitch:key.root,root:noteName(key.root),quality:key.quality,selection:'all',filter:'all',maxFret},true,()=>{
        const {isP,fretPos,visualStringPos}=renderFretboardCore(svg,{prefix:'keyfinder',maxFret});
        const scale=new Set(MusicTheory.pentatonicPCs(key.root,key.quality));
        for(let s=0;s<STRING_COUNT;s++)for(let f=0;f<=maxFret;f++){
          const pc=noteAt(s,f);if(!scale.has(pc))continue;
          const degree=MusicTheory.degreeFor(pc,key.root,key.quality),a=fretCenter(f,fretPos),b=visualStringPos(s);
          appearance.note(svg,{x:isP?b:a,y:isP?a:b,isP,color:DEGREE_COLORS[degree],label:noteName(pc),target:degree==='root',attrs:{'data-string':s,'data-fret':f,'data-degree':degree}});
        }
      });
    },
    openPenta(key){
      const root=noteName(key.root);
      // The detected scale is free for this Penta visit, not a general unlock.
      detectedPentaRoot=access.unlocked?null:root;state.root=root;state.quality=key.quality;
      settings.pentatonic='all';state.degreeFilter='all';go('pentatonic');
    }
  });
  const entryScreen=window.FretboardNavigation.read();
  // Tuner opens a modal over the home page when its module initializes.
  if(entryScreen!=='home'&&entryScreen!=='tuner')go(entryScreen,{history:false});
})();
