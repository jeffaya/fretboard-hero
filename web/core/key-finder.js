(() => {
  'use strict';
  const sameKey=(a,b)=>a&&b&&a.root===b.root&&a.quality===b.quality;
  // AnalyserNode frames overlap. Append only new PCM and send at most one
  // eight-second window at a time to the local WebAssembly worker.
  function waveformAnalysis(){
    let worker,buffer,used=0,previous=null,sent=-Infinity,busy=false,estimate=null;
    function close(){
      worker?.terminate();worker=null;buffer=null;estimate=null;
    }
    try{
      worker=new Worker('/core/key-essentia-worker.js?v=1');
      worker.onmessage=event=>{if(worker){busy=false;estimate=event.data}};
      worker.onerror=event=>{event.preventDefault();close()};
    }catch{close()}
    return {
      close,
      update({samples,sampleRate,now}){
        if(!worker)return null;
        const elapsed=previous===null?Infinity:now-previous;
        previous=now;
        if(!buffer||buffer.length!==sampleRate*8){
          buffer=new Float32Array(sampleRate*8);used=0;estimate=null;
        }
        const count=Math.min(samples.length,Math.max(0,Math.round(elapsed*sampleRate/1000)));
        const overflow=Math.max(0,used+count-buffer.length);
        if(overflow){buffer.copyWithin(0,overflow,used);used-=overflow}
        buffer.set(samples.subarray(samples.length-count),used);used+=count;
        if(!busy&&used>=sampleRate*2&&now-sent>=1500){
          const windowSamples=buffer.slice(0,used);
          busy=true;sent=now;
          worker.postMessage({samples:windowSamples,sampleRate},[windowSamples.buffer]);
        }
        return now-sent<3500?estimate:null;
      }
    };
  }
  function create({renderBoard,openPenta}){
    const $=id=>document.getElementById(id);
    const ui={start:$('keyListen'),status:$('keyStatus'),result:$('keyResult'),title:$('keyDetectedTitle'),reliability:$('keyReliability'),value:$('keyReliabilityValue'),primary:$('keyPrimary'),relative:$('keyRelative'),alternate:$('keyAlternate'),open:$('keyOpenPenta'),board:$('keyFretboard')};
    const zone=ui.start.parentElement,waves=[...zone.querySelectorAll('.key-wave')],reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let active=false,listening=false,analysis,waveform,result,chosen,lastEstimate=-Infinity,envelope=0,lastPulse=-Infinity,waveIndex=0;
    const label=key=>FretboardI18n.keyName(MusicTheory.noteName(key.root),key.quality);
    const status=message=>{
      const text=message?FretboardI18n.text(message):'';
      if(ui.status.textContent!==text)ui.status.textContent=text;
      ui.status.hidden=!text;
    };
    function listenState(value){
      listening=value;
      ui.start.setAttribute('aria-pressed',String(value));
      ui.start.querySelector('span').textContent=FretboardI18n.text(value?'Stop listening':'Tap to listen');
      if(!value){
        ui.start.setAttribute('aria-busy','false');
        waveform?.close();waveform=null;analysis=null;
        zone.style.setProperty('--key-level','0');
        waves.forEach(wave=>wave.getAnimations?.().forEach(animation=>animation.cancel()));
        envelope=0;lastPulse=-Infinity;
      }
    }
    function stop(){
      listenState(false);
      if(mic.state!=='off')mic.stop();
    }
    function pulse(frame){
      // Use the most recent 40 ms rather than the long FFT window. A rising
      // amplitude onset emits a ring; steady tones only modulate the glow.
      const {samples,sampleRate,now}=frame;
      if(!samples?.length||!sampleRate)return;
      const from=Math.max(0,samples.length-Math.floor(sampleRate*.04));
      let energy=0;
      for(let i=from;i<samples.length;i++)energy+=samples[i]*samples[i];
      const rms=Math.sqrt(energy/(samples.length-from));
      if(!Number.isFinite(rms))return;
      const level=Math.max(0,Math.min(1,(20*Math.log10(Math.max(rms,1e-6))+60)/48));
      zone.style.setProperty('--key-level',String(level));
      const onset=rms>.003&&rms>envelope*1.2+.001&&now-lastPulse>=280;
      envelope+=.3*(rms-envelope);
      if(!onset||reducedMotion.matches)return;
      lastPulse=now;
      const wave=waves[waveIndex++%waves.length];
      wave.getAnimations?.().forEach(animation=>animation.cancel());
      wave.animate?.([{transform:'scale(1)',opacity:.35+level*.45},{transform:'scale(1.52)',opacity:0}],{duration:900,easing:'ease-out'});
    }
    function candidates(relative=KeyDetector.relative(result)){
      return [[ui.primary,result],[ui.relative,relative],[ui.alternate,ui.alternate.hidden?null:result.alternate]];
    }
    function select(key,force=false,options=candidates()){
      const changed=!sameKey(chosen,key);
      chosen=key;
      for(const [button,candidate] of options){
        if(!candidate){button.classList.remove('active');button.setAttribute('aria-pressed','false');continue}
        const name=label(candidate);
        if(button.textContent!==name)button.textContent=name;
        const selected=sameKey(key,candidate);
        button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));
      }
      if(changed||force)renderBoard(ui.board,key);
    }
    function show(found,force=false){
      const changed=!sameKey(result,found);
      result=found;ui.result.hidden=false;
      const name=label(found);
      if(ui.title.textContent!==name)ui.title.textContent=name;
      const reliability=found.reliability;
      if(ui.reliability.getAttribute('aria-valuenow')!==String(reliability)){
        ui.reliability.setAttribute('aria-valuenow',String(reliability));
        ui.reliability.style.setProperty('--reliability-fill',reliability+'%');
        ui.reliability.dataset.level=reliability>=85?'high':reliability>=70?'medium':'low';
        ui.value.textContent=new Intl.NumberFormat(FretboardI18n.locale,{style:'percent',maximumFractionDigits:0}).format(reliability/100);
      }
      const relative=KeyDetector.relative(found);
      ui.alternate.hidden=found.confidence==='high'||sameKey(found.alternate,relative);
      const options=candidates(relative);
      const selection=!changed&&options.some(([,key])=>sameKey(key,chosen))?chosen:found;
      select(selection,force,options);status('');
    }
    const mic=FretboardMicrophone.create({fftSize:32768,interval:160,
      onState(state,error){
        if(!active)return;
        if(error){stop();status(FretboardMicrophone.errorMessage(error));return}
        if(!listening)return;
        if(state==='pending'){ui.start.setAttribute('aria-busy','true');status('Waiting for microphone…')}
        if(state==='on'){waveform??=waveformAnalysis();ui.start.setAttribute('aria-busy','false');status(result?'':'Listening…')}
        if(state==='off'){listenState(false);status('')}
      },
      onFrame(frame){
        if(!active||!listening)return;
        pulse(frame);
        const evidence=waveform?.update(frame);
        if(!analysis.add(frame)||frame.now-lastEstimate<400)return;
        lastEstimate=frame.now;
        const found=analysis.estimate(evidence);
        if(found)show(found);
      }
    });
    function start(){
      if(listening){
        // Keep the last reliable estimate and scale when the user stops.
        const heard=analysis.frames>0;
        stop();status(!result&&heard?'No clear key found. Play a louder or longer section and try again.':'');return;
      }
      analysis=KeyDetector.create();result=null;chosen=null;lastEstimate=-Infinity;
      ui.result.hidden=true;
      listenState(true);mic.start();
    }
    ui.start.addEventListener('click',start);
    ui.primary.addEventListener('click',()=>{if(result)select(result)});
    ui.relative.addEventListener('click',()=>{if(result)select(KeyDetector.relative(result))});
    ui.alternate.addEventListener('click',()=>{if(result&&!ui.alternate.hidden)select(result.alternate)});
    ui.open.addEventListener('click',()=>{if(chosen)openPenta(chosen)});
    return {
      enter(){active=true;if(result)show(result,true);else status('')},
      leave(){active=false;stop();status('')},
      resize(){if(active&&chosen&&!ui.result.hidden)renderBoard(ui.board,chosen)}
    };
  }
  window.KeyFinder=Object.freeze({create});
})();
