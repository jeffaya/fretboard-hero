/* One local-only microphone owner across the tuner and guided practice. */
(() => {
  'use strict';
  let owner=null;
  function release(){owner?.stop()}
  function preference(name,previousName){
    const key=`fretboard-${name}-microphone`;
    let enabled=true;
    try{
      const saved=localStorage.getItem(key)??(previousName?localStorage.getItem(`fretboard-${previousName}-microphone`):null);
      enabled=saved!=='off';
    }catch{}
    return {
      get enabled(){return enabled},
      setEnabled(value){enabled=Boolean(value);try{localStorage.setItem(key,enabled?'on':'off')}catch{}}
    };
  }
  function create({fftSize=8192,interval=90,onFrame,onState=()=>{}}){
    let stream,context,source,analyser,silentOutput,frame=0,generation=0,state='off',echoCancellation=false,recovering=false;
    let configuring=Promise.resolve();
    const report=(value,error)=>{state=value;onState(value,error)};
    function configure(captured){
      // Serialize live changes so leaving Rhythm always restores raw input,
      // even when a previous browser constraint request is still pending.
      const value=echoCancellation;
      configuring=configuring.then(async()=>{
        if(stream!==captured)return;
        await Promise.all(captured.getAudioTracks().map(async track=>{
          try{
            const cancellation=value&&track.getCapabilities?.().echoCancellation?.includes('all')?'all':value;
            await track.applyConstraints?.({echoCancellation:cancellation,noiseSuppression:false,autoGainControl:false});
          }catch{}
        }));
      });
      return configuring;
    }
    function clearAnalysisHistory(){
      if(!source)return;
      // A new analyser starts with a silent buffer. Keep the live track and
      // output graph so a player can start the next exercise immediately.
      if(analyser){source.disconnect(analyser);analyser.disconnect()}
      analyser=context.createAnalyser();analyser.fftSize=fftSize;analyser.smoothingTimeConstant=0;
      source.connect(analyser);analyser.connect(silentOutput);
    }
    function stop(){
      generation++;cancelAnimationFrame(frame);
      configuring=Promise.resolve();
      stream?.getTracks().forEach(track=>track.stop());stream=null;
      source?.disconnect();analyser?.disconnect();silentOutput?.disconnect();source=null;analyser=null;silentOutput=null;recovering=false;
      const old=context;context=null;if(old&&old.state!=='closed')old.close().catch(()=>{});
      if(owner===api)owner=null;
      report('off');
    }
    async function resumeAudio(audio){
      try{
        await audio.resume();
      }catch(error){
        if(error?.name!=='NotAllowedError')throw error;
        throw {name:'AudioSuspended'};
      }
      if(audio.state!=='running')throw {name:'AudioSuspended'};
    }
    async function start(authorizedStream){
      if(state!=='off'){
        if(authorizedStream&&authorizedStream!==stream)authorizedStream.getTracks().forEach(track=>track.stop());
        return;
      }
      release();owner=api;
      // The browser's microphone control already obtained consent and owns a live track.
      // Take ownership before setup so stop() also releases it if Web Audio fails.
      stream=authorizedStream||null;
      const token=++generation;report('pending');
      try{
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(!authorizedStream&&typeof navigator.mediaDevices?.getUserMedia!=='function')throw {name:window.isSecureContext===false?'InsecureContext':'CaptureUnavailable'};
        if(!Audio)throw {name:'AudioUnavailable'};
        const pendingContext=new Audio();context=pendingContext;
        // Start both requests in the user gesture. An autoplay-suspended context
        // can leave resume() pending until mic consent; do not block that prompt.
        pendingContext.resume().catch(()=>{});
        const requestedEcho=echoCancellation;
        const captured=authorizedStream||await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:requestedEcho,noiseSuppression:false,autoGainControl:false},video:false});
        if(token!==generation){captured.getTracks().forEach(track=>track.stop());return}
        stream=captured;
        if(authorizedStream||echoCancellation||requestedEcho!==echoCancellation)await configure(captured);
        if(token!==generation)return;
        analyser=context.createAnalyser();analyser.fftSize=fftSize;analyser.smoothingTimeConstant=0;
        source=context.createMediaStreamSource(stream);source.connect(analyser);
        // Keep the graph rendering on mobile WebViews without monitoring the mic.
        silentOutput=context.createGain();silentOutput.gain.value=0;
        analyser.connect(silentOutput);silentOutput.connect(context.destination);
        // The permission sheet / audio route can suspend the context after the
        // first resume. Resume again after acquiring the stream and wiring it.
        await resumeAudio(pendingContext);if(token!==generation)return;
        stream.getAudioTracks().forEach(track=>track.addEventListener('ended',()=>{if(token===generation)stop()}));
        context.addEventListener('statechange',async()=>{
          if(token!==generation||pendingContext.state==='running'||recovering)return;
          if(document.hidden||pendingContext.state==='closed'){stop();return}
          // A foreground interruption is recoverable. Actual navigation or
          // backgrounding still releases capture via the lifecycle handlers.
          recovering=true;report('pending');
          try{
            await resumeAudio(pendingContext);if(token!==generation)return;
            report('on');
          }catch(error){if(token===generation){stop();onState('off',error)}}
          finally{if(token===generation)recovering=false}
        });
        const latency=stream.getAudioTracks()[0]?.getSettings?.().latency;
        const inputLatencyMs=Number.isFinite(latency)&&latency>0?latency*1000:0;
        let samples=new Float32Array(fftSize),spectrum=new Float32Array(fftSize/2);
        let last=-Infinity;
        function tick(now){
          if(token!==generation)return;
          frame=requestAnimationFrame(tick);if(now-last<interval)return;last=now;
          if(pendingContext.state!=='running'||state!=='on')return;
          if(samples.length!==fftSize){samples=new Float32Array(fftSize);spectrum=new Float32Array(fftSize/2)}
          const readAt=performance.now();
          analyser.getFloatTimeDomainData(samples);analyser.getFloatFrequencyData(spectrum);
          onFrame({samples,spectrum,sampleRate:context.sampleRate,fftSize,now:readAt,capturedAt:readAt-inputLatencyMs});
        }
        report('on');frame=requestAnimationFrame(tick);
      }catch(error){if(token!==generation)return;stop();onState('off',error)}
    }
    const api={start,stop,clearAnalysisHistory,setInterval(value){interval=value},setFftSize(value){
      if(value===fftSize)return;
      if(!Number.isInteger(value)||value<32||value>32768||(value&(value-1)))throw new RangeError('Invalid FFT size');
      if(analyser)analyser.fftSize=value;
      fftSize=value;
    },setEchoCancellation(value){
      value=Boolean(value);if(value===echoCancellation)return configuring;
      echoCancellation=value;return stream?configure(stream):Promise.resolve();
    },get state(){return state}};
    return api;
  }
  function errorMessage(error){
    return ({
      InsecureContext:'Microphone access requires HTTPS. Open the secure version of this site.',
      CaptureUnavailable:'Microphone access is unavailable here. Open the site directly in an up-to-date browser.',
      AudioUnavailable:'Audio analysis is unavailable. Update your browser or system and try again.',
      AudioSuspended:'Audio paused. Tap the microphone to resume.',
      NotAllowedError:window.Capacitor?.isNativePlatform?.()?'Microphone access denied.':
        'Allow microphone access in the site and browser app settings, then tap the microphone again.'
    })[error?.name]||'Microphone unavailable.';
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release()});
  window.addEventListener('pagehide',release);
  window.Capacitor?.Plugins?.App?.addListener('appStateChange',({isActive})=>{if(!isActive)release()});
  window.FretboardMicrophone=Object.freeze({create,release,errorMessage,preference});
})();

