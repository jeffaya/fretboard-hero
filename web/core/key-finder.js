(() => {
  'use strict';
  const DURATION=20000;
  function create({renderBoard,openPenta}){
    const $=id=>document.getElementById(id);
    const ui={start:$('keyListen'),status:$('keyStatus'),meter:$('keyProgress'),result:$('keyResult'),title:$('keyDetectedTitle'),confidence:$('keyConfidence'),primary:$('keyPrimary'),relative:$('keyRelative'),alternate:$('keyAlternate'),open:$('keyOpenPenta'),board:$('keyFretboard')};
    let active=false, listening=false, startTime=null, deadline, analysis, result, chosen, lastCandidate;
    const label=key=>FretboardI18n.keyName(MusicTheory.noteName(key.root),key.quality);
    const status=message=>{ui.status.textContent=FretboardI18n.text(message)};
    function stop(){
      listening=false;clearTimeout(deadline);if(mic.state!=='off')mic.stop();
      ui.start.querySelector('span').textContent='Tap to listen';ui.meter.hidden=true;
    }
    function select(key){
      chosen=key;
      for(const [button,candidate] of [[ui.primary,result],[ui.relative,KeyDetector.relative(result)],[ui.alternate,result.alternate]]){
        if(!candidate)continue;
        button.textContent=label(candidate);
        const selected=key.root===candidate.root&&key.quality===candidate.quality;
        button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));
      }
      renderBoard(ui.board,key);
    }
    function show(found){
      result=found;ui.result.hidden=false;ui.title.textContent=label(found);
      ui.confidence.textContent=found.confidence==='high'?'High confidence':'Possible key — try another section to confirm';
      const relative=KeyDetector.relative(found);
      ui.alternate.hidden=found.confidence==='high'||(found.alternate.root===relative.root&&found.alternate.quality===relative.quality);
      select(found);
      status('Play along with the detected scale.');
    }
    function finish(){
      const found=analysis.estimate();stop();
      if(found)show(found);
      else status('No clear key found. Play a louder or longer section and try again.');
    }
    const mic=FretboardMicrophone.create({fftSize:32768,interval:160,
      onState(state,error){
        if(!active)return;
        if(error){stop();status(FretboardMicrophone.errorMessage(error));return}
        if(state==='pending'&&listening)status('Waiting for microphone…');
        if(state==='on'&&listening){
          if(startTime===null){startTime=performance.now();deadline=setTimeout(finish,DURATION)}
          status('Listening…');
        }
        if(state==='off'&&listening){stop();status('Tap the microphone to start listening.')}
      },
      onFrame(frame){
        if(!active||!listening||startTime===null)return;
        analysis.add(frame);
        const elapsed=frame.now-startTime;ui.meter.value=Math.min(DURATION,elapsed);
        if(elapsed>=5000){
          const best=analysis.estimate(),candidate=best?label(best):null;
          if(candidate!==lastCandidate){lastCandidate=candidate;if(candidate)ui.status.textContent=FretboardI18n.text('Possible key')+' · '+candidate;else status('Listening…')}
        }
        if(elapsed>=DURATION)finish();
      }
    });
    function start(){
      if(listening){stop();status('Tap the microphone to start listening.');return}
      analysis=KeyDetector.create();startTime=null;listening=true;lastCandidate=null;
      ui.result.hidden=true;ui.meter.value=0;ui.meter.hidden=false;ui.start.querySelector('span').textContent='Cancel';
      status('Waiting for microphone…');mic.start();
    }
    ui.start.addEventListener('click',start);
    ui.primary.addEventListener('click',()=>select(result));
    ui.relative.addEventListener('click',()=>select(KeyDetector.relative(result)));
    ui.alternate.addEventListener('click',()=>select(result.alternate));
    ui.open.addEventListener('click',()=>{if(chosen)openPenta(chosen)});
    return {enter(){active=true;if(result)show(result);else status('Tap the microphone to start listening.')},
      leave(){active=false;stop()},resize(){if(active&&chosen&&!ui.result.hidden)renderBoard(ui.board,chosen)}};
  }
  window.KeyFinder=Object.freeze({create});
})();
