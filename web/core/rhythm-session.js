(() => {
  'use strict';

  function create({root=document}={}){
    const $=selector=>root.querySelector(selector);
    const t=value=>window.FretboardI18n?.text(value)||value;
    let storage;
    try{storage=localStorage}catch{}
    // Guitar players already have a history under this key.
    const instrument=window.FRETBOARD_SITE_CONFIG?.instrument||'guitar';
    const historyKey='fretboard-rhythm-practice-v1';
    const practice=RhythmPatterns.practice(storage,instrument==='guitar'?historyKey:historyKey+'-'+instrument);
    const preference=FretboardMicrophone.preference('rhythm','routine');
    const gate=RhythmInput.createStrumGate();
    let active=false,exercise=null,progress=null,settleUntil=0;

    const completion=PracticeCompletion.create({
      root,
      panel:$('#rhythmFinish'),
      replayLabel:'Play again',
      onReplay(){
        enter();
        $('#rhythmHeading').focus({preventScroll:true});
      }
    });
    const microphone=FretboardMicrophone.create({fftSize:16384,interval:20,onFrame:listen,onState:audioState});
    const player=RhythmPlayer.create({
      root,
      onProgress(index,state){progress=state},
      onRepeat:practice.record,
      onComplete:complete,
      onAudioReset(){gate.reset();settleUntil=performance.now()+120}
    });

    function listen(frame){
      if(!active||!exercise||frame.now<settleUntil)return;
      gate.update({...frame,refractory:player.refractory,onAttack:at=>player.captureAttack(at,frame.now)});
      player.processInput(frame);
    }

    function audioState(state,error){
      const pending=state==='pending';
      const label=t(error?FretboardMicrophone.errorMessage(error):
        pending?'Allow microphone access':state==='on'?'Listening…':'Microphone off');
      const status=$('#rhythmMicStatus'),button=$('#rhythmMic');
      status.classList.toggle('is-error',Boolean(error));
      status.textContent=label;
      button.setAttribute('title',label);
      button.setAttribute('aria-checked',String(pending||state==='on'));
      button.setAttribute('aria-busy',String(pending));
      gate.reset();
      settleUntil=performance.now()+400;
      redraw();
    }
    function redraw(){
      if(active&&exercise)player.update(exercise,progress?.index||0,microphone.state==='on',progress);
    }
    function complete(){
      const exerciseCount=exercise.patterns.length;
      exercise=null;
      player.stop();
      microphone.stop();
      progress=null;
      $('#rhythmPractice').hidden=true;
      $('#rhythmListening').hidden=true;
      $('#rhythmActions').hidden=true;
      $('#rhythmHeadingTitle').textContent=t('Rhythm');
      $('#rhythmHint').textContent='';
      completion.show({title:'Rhythm complete!',exerciseCount});
    }
    function enter(){
      active=false;
      if(!exercise)exercise={patterns:practice.choose()};
      $('#rhythmPractice').hidden=false;
      $('#rhythmListening').hidden=false;
      $('#rhythmActions').hidden=false;
      completion.hide();
      // Acquire capture in the user's gesture before opening the speaker preview.
      if(preference.enabled)microphone.start();
      else audioState('off');
      active=true;
      redraw();
    }
    function leave(){
      active=false;
      player.stop();
      microphone.stop();
    }
    $('#rhythmNext').addEventListener('click',player.next);
    $('#rhythmMic').addEventListener('click',()=>{
      if(!active||!exercise)return;
      const enable=microphone.state==='off';
      preference.setEnabled(enable);
      if(enable)microphone.start();else microphone.stop();
    });
    if(window.ResizeObserver)new window.ResizeObserver(redraw).observe($('#rhythmPractice'));
    return {enter,leave};
  }
  window.RhythmSession=Object.freeze({create});
})();
