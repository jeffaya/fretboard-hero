(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const el=(tag,attrs={},text='')=>{const node=document.createElementNS(NS,tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);if(text)node.textContent=text;return node};
  function create({root,onProgress,onComplete,onAudioReset,onRepeat}){
    const $=selector=>root.querySelector(selector),t=value=>window.FretboardI18n?.text(value)||value,svg=$('#routineRhythmTab'),audio=RoutineRhythmAudio.create();
    let exercise=null,index=0,clock=null,playing=false,guided=false,frame=0,lastFrame=0,tempo=RoutineRhythm.DEFAULT_TEMPO,feedback=null,cells=[],request=0,lastSlot=-1,pendingAttacks=[];
    const pattern=()=>exercise.patterns[index];
    function text(selector,value){const node=$(selector);if(node.textContent!==value)node.textContent=value}
    function cancel(){cancelAnimationFrame(frame);frame=0;lastFrame=0}
    function save(){if(clock)onProgress(index,{clock,index,tempo})}
    function clearFeedback(){pendingAttacks=[];feedback=null;$('#routineRhythmFeedback').hidden=true}
    function makeClock(listening,now=performance.now()){return RoutineRhythm.create({pattern:pattern(),tempo,guided:listening,now,onRepeat:success=>onRepeat(pattern().id,success)})}
    function resumePractice(){
      if(!clock||document.hidden||document.querySelector?.('.tuner-dialog[open]'))return;
      clock.resume(performance.now());onAudioReset();save();start();paint(performance.now());
    }
    function drawScore(p){
      const score=$('#routineRhythmScore'),width=Math.max(240,svg.parentElement.clientWidth);
      const compact=window.FretboardControls.compactLayout.matches;
      const shortScreen=compact&&window.innerHeight<=480;
      const beatsPerRow=compact?Math.min(4,p.beats):p.beats;
      const beatWidth=width/beatsPerRow,gap=Math.min(20,beatWidth*.10);
      const spacing=(beatWidth-gap)/p.division;
      const radius=Math.min(shortScreen?14:compact?30:53,spacing*.40);
      const topSpace=shortScreen?17:compact?29:40;
      const labelSpace=shortScreen?15:compact?23:33;
      const rowHeight=topSpace+radius*2+labelSpace+(shortScreen?20:26),rows=Math.ceil(p.beats/beatsPerRow);
      svg.setAttribute('viewBox',`0 0 ${width} ${rows*rowHeight}`);
      svg.setAttribute('aria-label',t(p.name));
      score.replaceChildren();cells=[];
      for(let beat=0;beat<p.beats;beat++){
        const row=Math.floor(beat/beatsPerRow);
        const first=(beat%beatsPerRow)*beatWidth+(gap+spacing)/2;
        const last=first+(p.division-1)*spacing;
        const y=row*rowHeight+radius+topSpace;
        const countY=y+radius+labelSpace,beamY=countY+8;
        score.append(el('line',{x1:first,x2:last,y1:y,y2:y,class:'rhythm-track'}));
        score.append(el('path',{d:`M${first} ${beamY} v5 H${last} v-5`,class:'rhythm-beam'}));
        if(p.division===4)score.append(el('line',{x1:first,x2:last,y1:beamY+8,y2:beamY+8,class:'rhythm-beam'}));
        for(let sub=0;sub<p.division;sub++){
          const slot=beat*p.division+sub,stroke=p.slots[slot],x=first+sub*spacing;
          const group=el('g',{'data-slot':slot,class:'rhythm-slot'});
          if(stroke){
            group.append(el('title',{},t(stroke.mute==='percussive'?'Muted hit':stroke.mute==='palm'?'Palm mute':stroke.direction==='up'?'Up':'Down')));
            group.append(el('circle',{cx:x,cy:y,r:radius+Math.min(radius*.17,8),class:'rhythm-halo'}));
            group.append(el('circle',{cx:x,cy:y,r:radius,class:'rhythm-pick'}));
            const transform=`translate(${x} ${y}) scale(${radius/36})`;
            if(stroke.mute==='percussive')group.append(el('text',{transform,y:10,class:'rhythm-hit'},'×'));
            else group.append(el('path',{class:'rhythm-arrow',d:'M-4 -18 H4 V2 H12 L0 18 L-12 2 H-4 Z',transform:transform+(stroke.direction==='up'?' rotate(180)':'')}));
            const mark=[stroke.mute==='palm'?'PM':'',stroke.accent?'>':''].filter(Boolean).join(' ');
            if(mark)group.append(el('text',{x,y:y-radius-8,class:'rhythm-mark'},mark));
          }else{
            group.append(el('circle',{cx:x,cy:y,r:Math.min(4,radius*.22),class:'rhythm-rest'}));
          }
          const label=sub===0?String(beat+1):p.division===2?'&':['','e','&','a'][sub];
          group.append(el('text',{x,y:countY,class:sub===0?'rhythm-beat':'rhythm-subdivision'},label));
          score.append(group);cells.push({group,x,row,feedbackY:y-radius-30});
        }
      }
    }
    function build(){
      if(!exercise)return;
      const p=pattern();
      drawScore(p);
      text('#routineHeadingTitle',t(p.name));
      text('#routineHint',t('Right hand · Pattern {n} / {b}').replace('{n}',index+1).replace('{b}',exercise.patterns.length));
      const timing=t('Numbers = beats · & = halfway between beats · Beams = one beat');
      text('#routineLegend',[
        t('↓ Downstroke · ↑ Upstroke · × Muted hit · PM Palm-muted stroke · > Accent (play louder)'),
        timing+(p.division===4?' · '+t('e / a = second / fourth sixteenth of the beat'):''),
        t('No arrow = keep moving without striking · Pink = current stroke')
      ].join('\n'));
      const dots=$('#routineRepeatDots');dots.replaceChildren();
      for(let i=0;i<RoutineRhythm.REQUIRED_REPEATS;i++)dots.append(document.createElement('span'));
      $('#routineTempo').setAttribute('aria-label',t('Tempo'));
      paint(performance.now());
    }
    function paint(now){
      if(!clock)return;
      const s=clock.snapshot(now),slot=s.slot;
      cells.forEach(({group},i)=>{
        group.classList.toggle('is-current',i===slot&&!s.paused);
        group.classList.toggle('is-played',i<slot);
      });
      const show=feedback&&now<feedback.until&&!s.paused;
      $('#routineRhythmFeedback').hidden=!show;
      if(show){const cell=cells[feedback.slot];if(cell){const box=svg.viewBox?.baseVal,width=box?.width||Number(svg.getAttribute('viewBox').split(' ')[2]),height=box?.height||Number(svg.getAttribute('viewBox').split(' ')[3]);$('#routineRhythmFeedback').style.left=`${Math.max(15,Math.min(85,cell.x/width*100))}%`;$('#routineRhythmFeedback').style.top=`${Math.max(0,cell.feedbackY/height*100)}%`}}
      const successes=clock.snapshot(now).successes;
      text('#routineRepeatCount',`${successes} / ${RoutineRhythm.REQUIRED_REPEATS}`);
      Array.from($('#routineRepeatDots').children).forEach((dot,i)=>dot.classList.toggle('is-complete',i<successes));
      text('#routineRepeatStatus',t(!guided?'Turn on the mic to advance automatically.':playing?'Play along with the example. Headphones recommended.':''));
      $('#routineRepeatStatus').hidden=guided&&!playing;
      text('#routineRhythmPreview',t(playing?'Pause':'Listen'));$('#routineRhythmPreview').setAttribute('aria-pressed',String(playing));
      if(slot!==lastSlot&&slot>=0&&!s.paused){
        const cell=cells[slot],previous=cells[lastSlot];
        if(cell&&cell.row!==previous?.row)svg.querySelector(`[data-slot="${slot}"]`)?.scrollIntoView({block:'nearest',behavior:'auto'});
      }
      lastSlot=slot;
    }
    function tick(now){
      frame=0;if(!clock||clock.snapshot(now).paused)return;
      if(lastFrame&&now-lastFrame>350){clock.shift(now-lastFrame);audio.stop();onAudioReset();clearFeedback()}
      lastFrame=now;
      if(clock.tick(now)){next();return}
      if(playing)audio.schedule(pattern(),clock.snapshot(now));
      paint(now);frame=requestAnimationFrame(tick);
    }
    function start(){cancel();if(clock&&!clock.snapshot(performance.now()).paused)frame=requestAnimationFrame(tick)}
    function stopPlayback(){request++;audio.close();playing=false;$('#routineRhythmPreview').setAttribute('aria-busy','false')}
    async function startPlayback(){
      if(!clock||playing||document.hidden||document.querySelector?.('.tuner-dialog[open]'))return;
      const token=++request;$('#routineRhythmPreview').setAttribute('aria-busy','true');
      // A browser may leave resume() pending until a user gesture. Keep Listen
      // clickable so a tap can unlock audio; stale openings cannot start it.
      const ready=await audio.open();if(token!==request||!exercise)return;
      $('#routineRhythmPreview').setAttribute('aria-busy','false');
      if(!ready){stopPlayback();text('#routinePatternHelp',t('Audio preview unavailable.'));paint(performance.now());return}
      text('#routinePatternHelp','');
      const now=performance.now();playing=true;audio.schedule(pattern(),clock.snapshot(now));paint(now);
    }
    function next(){
      if(!exercise)return;
      stopPlayback();cancel();clearFeedback();index++;
      if(index===exercise.patterns.length){save();onComplete();return}
      clock=makeClock(guided);save();onAudioReset();lastSlot=-1;build();start();startPlayback();
    }
    $('#routineTempo').value=String(tempo);
    $('#routineTempo').addEventListener('change',event=>{
      const value=Number(event.target.value);if(!Number.isFinite(value)||value<20||value>120)return;tempo=value;if(!clock)return;
      const now=performance.now();clock.setTempo(tempo,now);clearFeedback();save();
      onAudioReset();if(playing){audio.stop();audio.schedule(pattern(),clock.snapshot(now))}
      start();paint(now);
    });
    $('#routineRhythmPreview').addEventListener('click',async()=>{
      if(!clock)return;
      if(playing){stopPlayback();paint(performance.now());return}
      await startPlayback();
    });
    function pauseForTuner(){if(clock){stopPlayback();clock.pause(performance.now());save();cancel();paint(performance.now())}}
    $('#routineTuner').addEventListener('click',pauseForTuner);
    $('#routineRhythmTuner').addEventListener('click',pauseForTuner);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&clock){stopPlayback();clock.pause(performance.now());save();cancel();paint(performance.now())}
      else if(!document.hidden)resumePractice();
    });
    document.addEventListener('close',event=>{if(event.target.classList?.contains('tuner-dialog'))resumePractice()},true);
    return {
      next,
      stop(){if(clock){clock.pause(performance.now());save()}stopPlayback();cancel();clearFeedback();exercise=null;clock=null;cells=[];lastSlot=-1},
      update(nextExercise,nextIndex=0,listening=false,progress=null){
        const next=nextExercise?.strumming?nextExercise:null;
        $('#routineStrumming').hidden=!next;
        if(!next){this.stop();return}
        let firstVisit=false;
        if(next!==exercise){
          this.stop();exercise=next;index=Math.min(next.patterns.length-1,nextIndex);guided=listening;
          tempo=progress?.tempo||tempo;$('#routineTempo').value=String(tempo);
          clock=progress?.clock||makeClock(guided);if(clock.snapshot(performance.now()).guided!==guided)clock.setGuided(guided,performance.now());
          if(progress?.clock)clock.resume(performance.now());
          firstVisit=!progress?.clock;save();onAudioReset();start();
        }else if(guided!==listening){pendingAttacks=[];guided=listening;clock.setGuided(guided,performance.now());onAudioReset()}
        build();if(firstVisit)startPlayback();
      },
      captureAttack(at,now){
        if(!clock||!guided||clock.snapshot(now).paused)return;
        if(audio.reference?.(now))pendingAttacks.push(at);
        else this.attack(at,now);
      },
      processInput({samples,sampleRate,now}){
        if(!clock||!guided||clock.snapshot(now).paused){pendingAttacks=[];return}
        const ready=pendingAttacks.filter(at=>now-at>=60);pendingAttacks=pendingAttacks.filter(at=>now-at<60);
        if(!ready.length)return;
        const reference=audio.reference?.(now);
        // Classify the waveform after its attack, then grade its original time.
        // A simultaneous guitar stroke remains eligible: no beat is muted.
        const echo=reference&&RoutineEcho.isGuideOnly(samples,sampleRate,reference);
        for(const at of ready)if(now-at<=120&&!echo)this.attack(at,now);
      },
      attack(at,now){
        if(!clock)return;const value=clock.attack(at);if(!value||!value.accepted&&value.inTime)return;
        feedback={...value,until:now+Math.min(900,clock.snapshot(now).beatMs)};
        text('#routineRhythmGrade',t(value.grade));const host=$('#routineRhythmFeedback');host.classList.toggle('rhythm-feedback-pop',false);void host.offsetWidth;host.classList.toggle('rhythm-feedback-pop',true);paint(now);
      },
      get refractory(){return clock?.refractory||100}
    };
  }
  window.RoutineStrumming=Object.freeze({create});
})();
