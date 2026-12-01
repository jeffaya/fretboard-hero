(() => {
  'use strict';
  function create({root=document,engine,refreshControls,renderBoard,pulseCount,random=Math.random,encouragementRandom=Math.random}){
    const $=s=>root.querySelector(s),access=window.FRETBOARD_ACCESS||{unlocked:true},premium=window.FRETBOARD_PREMIUM;
    const t=value=>window.FretboardI18n?.text(value)||value;
    const board=$('#routineBoard'),stage=board.parentElement;
    const state={root:'A',quality:'minor',index:0},completed=new Set(),gate=RoutineGuide.createGate(),strumGate=RoutineGuide.createStrumGate();
    let storage;try{storage=localStorage}catch{}
    const rhythmPractice=RoutinePatterns.practice(storage);let patterns=RoutinePatterns.defaults();
    function chooseRhythmPatterns(){
      if(engine.profile.family==='guitar')patterns=rhythmPractice.choose();
    }
    const detector=FretboardChordDetector.create({minMidi:Math.min(...engine.courses.map(c=>c.midi)),maxMidi:Math.max(...engine.courses.map(c=>c.midi))+15});
    const encouragements=RoutineEncouragement.createDeck(encouragementRandom);
    let exercises=[],guides=[],active=false,transition=0,settleUntil=0,lastPitches=[];
    const micPreference=FretboardMicrophone.preference('routine');
    const microphone=FretboardMicrophone.create({fftSize:16384,interval:80,onFrame:listen,onState:audioState});
    const strumming=RoutineStrumming.create({root,
      onProgress(index,progress){if(current()){current().index=index;current().rhythm=progress;renderNext()}},onComplete:advance,onRepeat:(id,success)=>rhythmPractice.record(id,success),onAudioReset:()=>{strumGate.reset();settleUntil=performance.now()+120}
    });
    function resetGates(repeat=false){
      gate.reset(repeat);strumGate.reset();
      if(exercises[state.index]?.strumming){settleUntil=performance.now()+400;return}
      settleUntil=0;
      if(microphone.state==='on')microphone.clearAnalysisHistory();
    }
    // A short CSS celebration, created once and replayed only on completion.
    const confettiColors=['#ff9814','#70f7ff','#ff4ed8','#ffe38a','#b88cff'];
    for(let i=0;i<40;i++){
      const piece=document.createElement('i');
      piece.setAttribute('style',`--x:${(i*37)%100}%;--drift:${(i%7-3)*18}px;--delay:${(i%9)*.08}s;--turn:${(i%2?1:-1)*(360+i*17)}deg;background:${confettiColors[i%confettiColors.length]}`);
      $('#routineConfetti').append(piece);
    }
    function current(){return guides[state.index]}
    function focusHeading(){
      const heading=$('.routine-cue').hidden?$('#routineHeading'):$('#routineContext');
      heading.focus({preventScroll:true});
    }
    function currentSection(){return exercises[state.index]?.sections?.[current()?.section||0]}
    function targetPitches(){
      const guide=current(),column=exercises[state.index]?.columns[guide?.index];
      return column?[...new Set(column.notes.map(n=>engine.midiAt(n.string,n.fret)))].sort((a,b)=>a-b):[];
    }
    function soundKey(pitches){
      return pitches.length>1?`${Math.min(...pitches)}:${[...new Set(pitches.map(midi=>midi%12))].sort((a,b)=>a-b).join(',')}`:pitches.join(',');
    }
    function draw(){
      if(!active||!exercises.length||state.index>=5||transition)return;
      const guided=microphone.state==='on',exercise=exercises[state.index],section=currentSection();
      const column=exercise.columns[current().index];
      const rootRecall=Boolean(exercise.rootJourney&&section.recall&&!current().rootRevealed);
      $('#routineRootReveal').hidden=!rootRecall;
      $('#routineKey').hidden=Boolean(exercise.strumming);
      stage.hidden=Boolean(exercise.strumming);
      $('#routineNoteProgress').hidden=Boolean(exercise.strumming);
      $('#routineCount').hidden=Boolean(exercise.strumming);
      $('#routineRhythm').hidden=!exercise.strumming;
      $('#routineTitle').textContent=t(exercise.strumming?'Right-hand warm-up':exercise.id==='penta'?'Pentatonic':exercise.step);
      microphone.setInterval?.(exercise.strumming?20:16);
      // A shorter FFT lets the isolated third emerge from the previous triad.
      // Full chords, low bass notes and the rhythm echo reference need longer windows.
      let fftSize=8192;
      if(exercise.strumming||engine.profile.family==='bass')fftSize=16384;
      else if(column?.kind==='third')fftSize=4096;
      microphone.setFftSize?.(fftSize);
      // Match the known guide against raw instrument input. Speech-oriented
      // browser cancellation can suppress guitar and alter that reference.
      microphone.setEchoCancellation?.(false);
      if(!exercise.strumming){
        const columns=section?exercise.columns.slice(section.start,section.end):exercise.columns;
        const index=current().index-(section?.start||0);
        const context=[];
        $('#routineKey').textContent=FretboardI18n.keyName(state.root,state.quality);
        if(section?.diagonal)context.push(t(`Diagonal ${section.diagonal}`));
        if(section?.label)context.push(t(section.label));
        if(section?.set)context.push(t(`Strings ${section.set}`));
        if(exercise.rootJourney)context.push(t(section.recall?'Returning':'Ascending'));
        const rangeColumns=section?.label==='Returning'?exercise.columns.slice(section.start-1,section.end):columns;
        const fretRange=RoutineRenderer.windowFor(rangeColumns);
        context.push(t(`Frets ${fretRange[0]}–${fretRange[1]}`));
        $('#routineDetail').textContent=context.join(' · ');
        $('#routineNoteProgress').textContent=`${Math.min(index+1,columns.length)} / ${columns.length}`;
        $('#routineCountUnit').textContent=t(exercise.columns.some(col=>col.notes.length>1)?'Positions':'Notes');
        if(column&&index<columns.length){
          const {notes}=column,note=notes[0],course=engine.courses[note.string].name,string=engine.stringCount-note.string;
          const names=notes.map(n=>{
            const name=column.noteName||MusicTheory.noteName(engine.noteAt(n.string,n.fret));
            return window.FretboardI18n?.note(name)||name;
          });
          $('#routineTarget').textContent=names.join(' · ');
          const ambiguous=engine.courses.some((other,i)=>i!==note.string&&other.name===course);
          const position=ambiguous?`${course} string ${string}, fret ${note.fret}`:`${course} string, fret ${note.fret}`;
          $('#routinePosition').textContent=notes.length>1?t(column.label||'Play each triad together.'):t(position);
        }
        board.setAttribute('role',guided?'img':'button');
        board.setAttribute('tabindex',guided?'-1':'0');
        const boardLabel=[$('#routineTarget').textContent,$('#routinePosition').textContent];
        if(column?.subLabel)boardLabel.push(t(column.subLabel));
        if(column?.holdMs)boardLabel.push(t(`Root: ${column.noteName} — let it ring`));
        if(!guided)boardLabel.push(t('Tap the fretboard for the next note'));
        board.setAttribute('title',guided?'':t('Tap the fretboard for the next note'));
        board.setAttribute('aria-label',boardLabel.join(' · '));
        renderBoard(board,{...exercise,columns,fretRange,rootRecall},engine,index);
      }else{
        $('#routineTarget').textContent='';
        $('#routinePosition').textContent=t('Use any chord, or mute the strings.');
        $('#routineDetail').textContent='';
      }
      strumming.update(active?exercise:null,current().index,guided,current().rhythm);
      if(guided){
        const status=t(column?.holdMs?`Root: ${column.noteName} — let it ring`:'Listening…');
        $('#routineMicStatus').textContent=status;$('#routineMic').setAttribute('title',status);
      }
    }
    function audioState(value,error){
      const on=value==='on';
      $('#routineMic').disabled=state.index===5;
      $('#routineMic').setAttribute('aria-checked',String(on||value==='pending'));
      $('#routineMic').setAttribute('aria-busy',String(value==='pending'));
      $('#routineListening').hidden=!active||state.index===5;
      $('#routineMicStatus').classList.toggle('is-error',Boolean(error));
      $('#routineMicStatus').textContent=t(error?FretboardMicrophone.errorMessage(error):value==='pending'?'Allow microphone access':'Microphone off');
      $('#routineMic').setAttribute('title',$('#routineMicStatus').textContent);
      resetGates();
      draw();
      if(on){
        if(!exercises[state.index]?.strumming&&current()?.index===(currentSection()?.end||exercises[state.index]?.columns.length))advance();
      }
    }
    function listen({samples,spectrum,sampleRate,fftSize,now}){
      if(!active||state.index>=5||transition||now<settleUntil)return;
      if(exercises[state.index].strumming){
        strumGate.update({samples,sampleRate,now,refractory:strumming.refractory,onAttack:at=>strumming.captureAttack(at,now)});
        strumming.processInput({samples,sampleRate,now});
        return;
      }
      const pitches=targetPitches();if(!pitches.length)return;
      const exercise=exercises[state.index],column=exercise.columns[current().index];
      // Use recent audio for legato arrivals. Low bass pitches need more cycles.
      const windowSeconds=engine.profile.family==='bass' ? 0.08 : 0.06;
      const recent=samples.subarray(-Math.ceil(sampleRate*windowSeconds));
      let energy=0;for(const value of recent)energy+=value*value;
      const level=Math.sqrt(energy/recent.length),chord=pitches.length>1;
      let match=false;
      if(level>=FretboardPitch.minLevel){
        if(chord)match=detector.matches(detector.analyze(spectrum,sampleRate,fftSize),pitches);
        else{
          // Ringing strings weaken YIN's periodicity score. Liaisons also
          // need independent confirmation of the dominant voice below.
          const hz=FretboardPitch.detect(recent,sampleRate,{maxFrequency:1500,ringingTargetMidi:column.kind==='third'?pitches[0]:undefined});
          const tolerance=engine.profile.family==='guitar'&&(exercise.id==='penta'||exercise.id==='triads')?45:38;
          match=Boolean(hz&&Math.abs(FretboardPitch.cents(hz,pitches[0]))<=tolerance);
          // A liaison is one isolated note. A full triad whose fundamental
          // happens to be that third must not skip the single-note target.
          if(match&&column.kind==='third'){
            const result=detector.analyze(spectrum,sampleRate,fftSize);
            match=detector.matchesSingle(result,pitches[0]);
          }
        }
      }
      if(!gate.update({match,level,now,chord,holdMs:column.holdMs??32,minConfirmations:chord?3:2,maxGapMs:120}))return;
      lastPitches=pitches;confirmNote();
      if(current().index===(currentSection()?.end||exercises[state.index].columns.length)){advance();return}
      // Distinct targets can follow legato. An identical sound needs a fresh attack or release.
      const next=targetPitches();gate.reset(soundKey(next)===soundKey(pitches));
    }
    function cancelTransition(){
      clearTimeout(transition);transition=0;
      $('#routineTransition').hidden=true;$('#routineNext').disabled=false;
      $('#routineExercise').classList.toggle('is-transitioning',false);
    }
    function renderNext(){
      const exercise=exercises[state.index];
      if(!exercise)return;
      const nextSection=exercise.sections?.[current().section+1];
      let label='Next →';
      if(nextSection?.label==='Returning')label='Return →';
      else if(nextSection?.diagonal)label=`${t(`Diagonal ${nextSection.diagonal}`)} →`;
      else if(nextSection)label=exercise.rootJourney?'Return →':'Next strings →';
      else if((!exercise.strumming||current().index===exercise.patterns.length-1)&&
        exercises.every((_,i)=>i===state.index||completed.has(i)))label='Done';
      $('#routineNext').textContent=t(label);
    }
    function render(){
      const done=state.index===5;
      const isRoot=exercises[state.index]?.id==='root';
      $('#routineHeadingTitle').textContent=isRoot?FretboardI18n.keyName(state.root,state.quality):t('DAILY ROUTINE');
      $('#routineRootHint').hidden=!isRoot;
      $('.routine-cue').hidden=isRoot;
      $('#routineSteps').replaceChildren();
      exercises.forEach((item,i)=>{
        const step=document.createElement('li'),button=document.createElement('button');
        button.type='button';button.className='ui-step';button.textContent=t(item.step);button.dataset.step=String(i+1);button.dataset.exercise=item.id;
        button.addEventListener('click',()=>{
          strumming.stop();cancelTransition();state.index=i;
          if(completed.has(i)||(!exercises[state.index].strumming&&current().index===exercises[state.index].columns.length)){current().index=0;current().section=0;current().rhythm=null;current().rootRevealed=false}
          resetGates();render();focusHeading();
          if(currentSection()&&current().index===currentSection().end)advance();
        });
        step.append(button);
        step.classList.toggle('is-current',i===state.index);step.classList.toggle('is-complete',completed.has(i));
        if(i===state.index)button.setAttribute('aria-current','step');
        $('#routineSteps').append(step);
      });
      $('#routinePosition').textContent='';
      $('#routineInstruction').hidden=!done;
      if(done){
        $('#routineTitle').textContent=t('Routine complete!');
        $('#routineKey').hidden=false;
        $('#routineKey').textContent=FretboardI18n.keyName(state.root,state.quality);
        $('#routineDetail').textContent=t('Five exercises completed');
        $('#routineTarget').textContent='';
        $('#routineInstruction').textContent=t('Five exercises. One key. You did it! Keep building your skills in Learn, or put your knowledge to the test in Quiz.');
        stage.hidden=true;
        for(const id of ['routineCount','routineRhythm','routineRootReveal'])$('#'+id).hidden=true;
        strumming.update(null);
      }
      $('#routineCelebration').hidden=!done;$('#routineExercise').classList.toggle('is-complete',done);
      $('#routineNext').hidden=done;$('#routineFinish').hidden=!done;
      renderNext();
      $('#routineMic').disabled=done;
      $('#routineListening').hidden=!active||done;
      draw();
      for(const key of ['root','quality'])$('#routine'+(key==='root'?'Root':'Quality')+'Controls').querySelectorAll('button').forEach(b=>{
        const active=b.dataset.value===state[key];b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
      });
      refreshControls();
    }
    function advance(){
      if(state.index>=5||transition||!active)return;
      strumming.stop();
      $('#routineTransition').hidden=false;$('#routineNext').disabled=true;
      // Encourage practice, including manual continuation, without claiming a score.
      const encouragement=encouragements.next();
      $('#routineEncouragement').textContent=t('Keep it going!');
      $('#routineEncouragementDetail').textContent=t(encouragement.text);
      $('#routineEncouragementCredit').textContent=t('Inspired by');
      $('#routineEncouragementAuthor').textContent=encouragement.author;
      $('#routineExercise').classList.toggle('is-transitioning',true);
      transition=setTimeout(completeTransition,2600);
    }
    function completeTransition(){
      if(!transition)return;
      cancelTransition();if(!active)return;
      const section=currentSection(),hasNextSection=section&&current().section<exercises[state.index].sections.length-1;
      if(hasNextSection){current().index=section.end;current().section++;current().rootRevealed=false}
      else{
        completed.add(state.index);state.index++;
        if(state.index===5&&completed.size<5)state.index=exercises.findIndex((_,i)=>!completed.has(i));
      }
      if(state.index===5)microphone.stop();
      else resetGates(soundKey(targetPitches())===soundKey(lastPitches));
      render();focusHeading();$('#routineSteps').scrollIntoView({block:'nearest',behavior:'auto'});
    }
    window.FretboardModal?.addClose($('#routineTransition'),completeTransition);
    function reset(){
      strumming.stop();cancelTransition();completed.clear();state.index=0;encouragements.reset();lastPitches=[];
      exercises=RoutineExercises.create({engine,root:state.root,quality:state.quality,random,patterns});
      guides=exercises.map(()=>({index:0,section:0}));
      resetGates();render();
    }
    function setup(id,values,key){
      const host=$('#'+id),feature='routine'+key[0].toUpperCase()+key.slice(1);
      values.forEach(value=>{
        const b=document.createElement('button');b.type='button';b.textContent=key==='quality'?value.toUpperCase():(window.FretboardI18n?.note(value)||value);b.dataset.value=value;
        if(!access.unlocked)premium.mark(b,feature,value);
        b.addEventListener('click',()=>{
          if(!access.unlocked&&!access.allows(feature,value)){premium.open();return}
          if(state[key]===value)return;
          state[key]=value;reset();
        });host.append(b);
      });
    }
    setup('routineRootControls',MusicTheory.NOTES,'root');setup('routineQualityControls',['major','minor'],'quality');
    $('#routineNext').addEventListener('click',()=>{if(exercises[state.index]?.strumming)strumming.next();else advance()});
    $('#routineRootReveal').addEventListener('click',()=>{
      if(!active||transition||!exercises[state.index]?.rootJourney||!currentSection()?.recall)return;
      current().rootRevealed=true;draw();
    });
    $('#routineMic').addEventListener('click',()=>{
      if(!active||state.index>=5)return;
      const enable=microphone.state==='off';micPreference.setEnabled(enable);
      if(enable)microphone.start();else microphone.stop();
    });
    $('#routineReplay').addEventListener('click',()=>{
      if(state.index!==5)return;
      const roots=MusicTheory.NOTES.filter(note=>note!==state.root);
      state.root=access.unlocked?roots[Math.floor(random()*roots.length)]:'A';
      if(!access.unlocked)state.quality='minor';
      chooseRhythmPatterns();reset();if(micPreference.enabled)microphone.start();focusHeading();$('#routineSteps').scrollIntoView({block:'nearest',behavior:'auto'});
    });
    function confirmNote(){
      current().index++;
      draw();
      pulseCount($('#routineNoteProgress'));
    }
    function manualNote(){
      if(!active||transition||microphone.state!=='off'||state.index>=5||exercises[state.index].strumming)return;
      confirmNote();
      if(current().index===(currentSection()?.end||exercises[state.index].columns.length))advance();
    }
    board.addEventListener('click',manualNote);
    board.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();manualNote()}
    });
    if(window.ResizeObserver)new window.ResizeObserver(()=>draw()).observe(stage);
    return {
      resize(){draw()},
      leave(){active=false;cancelTransition();microphone.stop();strumming.stop()},
      enter(){active=true;microphone.stop();state.root=access.unlocked?MusicTheory.NOTES[Math.floor(random()*MusicTheory.NOTES.length)]:'A';state.quality='minor';chooseRhythmPatterns();reset();if(micPreference.enabled)microphone.start()}
    };
  }
  window.RoutineSession=Object.freeze({create});
})();

