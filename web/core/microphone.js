/* One local-only microphone owner across the tuner and guided practice. */
(() => {
  'use strict';
  let owner=null;
  const native=window.Capacitor;
  const nativeLifecycle=['ios','android'].includes(native?.getPlatform?.())&&native.Plugins?.App;
  function release(){owner?.stop()}
  // AudioContext.resume() can stay pending after the capture permission was granted.
  // Allow another tap if the browser cannot start its audio output on this gesture.
  async function resumeAudio(context){
    let timer;
    try{
      await Promise.race([context.resume(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject({name:'AudioSuspended'}),4000);
      })]);
      if(context.state!=='running')throw {name:'AudioSuspended'};
    }catch{throw {name:'AudioSuspended'}}
    finally{clearTimeout(timer)}
  }
  function preference(name){
    const key=`fretboard-${name}-microphone`;
    let enabled=true;
    try{enabled=localStorage.getItem(key)!=='off'}catch{}
    return {
      get enabled(){return enabled},
      setEnabled(value){enabled=Boolean(value);try{localStorage.setItem(key,enabled?'on':'off')}catch{}}
    };
  }
  function create({fftSize=8192,interval=90,onFrame,onState=()=>{}}){
    let stream,context,source,analyser,silentOutput,frame=0,generation=0,state='off',echoCancellation=false,recovering=false;
    let configuring=Promise.resolve(),requestingPermission=false;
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
      generation++;requestingPermission=false;cancelAnimationFrame(frame);
      configuring=Promise.resolve();
      stream?.getTracks().forEach(track=>track.stop());stream=null;
      source?.disconnect();analyser?.disconnect();silentOutput?.disconnect();source=null;analyser=null;silentOutput=null;recovering=false;
      const old=context;context=null;if(old&&old.state!=='closed')old.close().catch(()=>{});
      if(owner===api)owner=null;
      report('off');
    }
    async function start({onEntry=false}={}){
      if(state!=='off')return;
      release();owner=api;const token=++generation;report('pending');
      try{
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(typeof navigator.mediaDevices?.getUserMedia!=='function')throw {name:window.isSecureContext===false?'InsecureContext':'CaptureUnavailable'};
        if(!Audio)throw {name:'AudioUnavailable'};
        if(onEntry&&navigator.userActivation?.isActive===false){
          // A deep link or history restore may run before the first user gesture.
          let permission;
          try{permission=await navigator.permissions?.query({name:'microphone'})}catch{}
          if(token!==generation)return;
          if(permission?.state==='denied')throw {name:'NotAllowedError'};
          if(permission?.state!=='granted'){stop();return}
        }
        const pendingContext=new Audio();context=pendingContext;
        // Start both requests in the user gesture. An autoplay-suspended context
        // can leave resume() pending until mic consent; do not block that prompt.
        pendingContext.resume().catch(()=>{});
        const requestedEcho=echoCancellation;
        requestingPermission=true;
        let captured,defaultInput=false;
        try{
          captured=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:requestedEcho,noiseSuppression:false,autoGainControl:false},video:false});
        }catch(error){
          if(token!==generation||!['OverconstrainedError','NotSupportedError'].includes(error.name))throw error;
          captured=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
          defaultInput=true;
        }
        if(token!==generation){captured.getTracks().forEach(track=>track.stop());return}
        stream=captured;requestingPermission=false;
        if(document.hidden&&!nativeLifecycle){stop();return}
        if(defaultInput||echoCancellation||requestedEcho!==echoCancellation)await configure(captured);
        if(token!==generation)return;
        source=context.createMediaStreamSource(stream);
        // Keep the graph rendering on mobile WebViews without monitoring the mic.
        silentOutput=context.createGain();silentOutput.gain.value=0;
        clearAnalysisHistory();silentOutput.connect(context.destination);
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
        let samples=new Float32Array(fftSize),spectrum=new Float32Array(fftSize/2);
        let last=-Infinity;
        function tick(now){
          if(token!==generation)return;
          frame=requestAnimationFrame(tick);if(now-last<interval)return;last=now;
          if(pendingContext.state!=='running'||state!=='on')return;
          if(samples.length!==fftSize){samples=new Float32Array(fftSize);spectrum=new Float32Array(fftSize/2)}
          analyser.getFloatTimeDomainData(samples);analyser.getFloatFrequencyData(spectrum);
          onFrame({samples,spectrum,sampleRate:context.sampleRate,fftSize,now});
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
    },get state(){return state},get requestingPermission(){return requestingPermission}};
    return api;
  }
  function errorMessage(error){
    return ({
      InsecureContext:'Microphone access requires HTTPS. Open the secure version of this site.',
      CaptureUnavailable:'Microphone access is unavailable here. Open the site directly in an up-to-date browser.',
      AudioUnavailable:'Audio analysis is unavailable. Update your browser or system and try again.',
      AudioSuspended:'Tap the microphone to start listening.',
      NotAllowedError:'Allow microphone access in the site or app settings, then try again.'
    })[error?.name]||'Microphone unavailable.';
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!owner?.requestingPermission)release()});
  window.addEventListener('pagehide',release);
  // On iOS a permission sheet resigns active. Only entering the background
  // should cancel it. Android's appStateChange(false) is emitted on stop.
  if(native?.getPlatform?.()==='ios')nativeLifecycle?.addListener('pause',release);
  else if(nativeLifecycle)nativeLifecycle.addListener('appStateChange',({isActive})=>{if(!isActive)release()});
  window.FretboardMicrophone=Object.freeze({create,release,errorMessage,preference});
})();

