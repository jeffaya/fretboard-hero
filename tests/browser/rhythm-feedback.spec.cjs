const {test,expect,ready}=require('./fixtures.cjs');
const fs=require('node:fs');

// Optional original IDMT recordings for desktop audio QA. CI uses local synthesized strokes.
const recordings=process.env.RHYTHM_QA_CHORD&&process.env.RHYTHM_QA_MUTED?{
  chord:fs.readFileSync(process.env.RHYTHM_QA_CHORD).toString('base64'),
  muted:fs.readFileSync(process.env.RHYTHM_QA_MUTED).toString('base64')
}:null;

test('Speaker guide and delayed guitar reach the live microphone analyser and only played strokes earn rings',async({page})=>{
  await page.addInitScript(recordings=>{
    const Context=window.AudioContext||window.webkitAudioContext;
    let speaker,stream,delay;
    let opening;
    // The guide and synthetic input use the same native Web Audio render clock.
    // The 175 ms acoustic delay is measured on this device's sample clock.
    class DeviceContext extends Context{
      constructor(...args){
        if(speaker&&speaker.state!=='closed')return speaker;
        super(...args);
        speaker=this;
      }

      createMediaStreamSource(captured){
        // Feed the virtual device to the native analyser on the guide's render
        // clock, without a second trip through the host's media stream backend.
        if(stream && captured===stream)return delay;
        return super.createMediaStreamSource(captured);
      }

      resume(){
        // Capture and preview open the same virtual device in the same gesture.
        // Share its startup so neither graph races a second native resume.
        opening??=this.openDevice().finally(()=>{opening=null});
        return opening;
      }

      async openDevice(){
        await super.resume();
        if(this.currentTime>0&&this.state==='running')return;
        const waitForClock=async()=>{
          const probe=this.createBufferSource(),start=this.currentTime;
          probe.buffer=this.createBuffer(1,128,this.sampleRate);
          // Keep the native render graph active until it has actually advanced.
          // A single short buffer can end before a macOS output has settled.
          probe.loop=true;
          probe.connect(this.destination);
          nativeStart.call(probe);
          try{
            const deadline=performance.now()+3500;
            while(this.currentTime<=start&&performance.now()<deadline){
              await new Promise(resolve=>setTimeout(resolve,25));
            }
            return this.currentTime>start;
          }finally{probe.stop();probe.disconnect()}
        };
        // A macOS WebKit output can report running before rendering its first
        // sample. Reopen that output once if its hardware clock stays at zero.
        if(await waitForClock())return;
        await super.suspend();
        await super.resume();
        if(!await waitForClock())throw new Error('Virtual audio device failed to render after reopening');
      }
    }
    if(window.AudioContext)window.AudioContext=DeviceContext;else window.webkitAudioContext=DeviceContext;
    const clips={},state=window.rhythmInput={mode:'guide',scheduled:[],guideReceived:false,prepared:false,prepareError:null};
    state.prepare=async()=>{
      try{
        const device=new DeviceContext();
        await device.resume();
        await microphone();
        state.prepared=device.state==='running'&&device.currentTime>0;
      }catch(error){state.prepareError=String(error)}
    };
    const readSamples=AnalyserNode.prototype.getFloatTimeDomainData;
    AnalyserNode.prototype.getFloatTimeDomainData=function(samples){
      const result=readSamples.call(this,samples);
      if(this.context===speaker && state.mode==='guide' && !state.guideReceived){
        state.guideReceived=samples.some(sample=>Math.abs(sample)>.001);
      }
      return result;
    };
    state.output=()=>({
      ready:state.scheduled.length>=5,guideReceived:state.guideReceived,
      trackState:stream?.getAudioTracks()[0]?.readyState,scheduled:state.scheduled,state:speaker?.state,
      renderTime:speaker?.currentTime,outputTimestamp:speaker?.getOutputTimestamp?.(),pageTime:performance.now(),
      prepared:state.prepared,prepareError:state.prepareError
    });
    async function microphone(){
      if(stream)return stream;
      await speaker.resume();
      delay=speaker.createDelay(1);
      delay.channelCount=1;
      delay.channelCountMode='explicit';
      delay.delayTime.value=.175;
      for(const kind of ['chord','muted']){
        if(recordings){
          const bytes=Uint8Array.from(atob(recordings[kind]),c=>c.charCodeAt(0));
          clips[kind]=await speaker.decodeAudioData(bytes.buffer);
        }else{
          const rate=speaker.sampleRate,buffer=speaker.createBuffer(1,Math.ceil(rate*.32),rate);
          const data=buffer.getChannelData(0);let seed=123;
          for(let i=0;i<data.length;i++){
            const t=i/rate;seed=seed*16807%2147483647;
            data[i]=kind==='muted'?.11*(seed/2147483647*2-1)*Math.exp(-42*t):
              .045*(Math.sin(2*Math.PI*110*t)+Math.sin(2*Math.PI*164.81*t)+Math.sin(2*Math.PI*261.63*t))*Math.exp(-11*t);
          }
          clips[kind]=buffer;
        }
      }
      // The virtual microphone also exposes a live mono track carrying the same
      // samples for stream settings, constraints and track lifecycle checks.
      const destination=speaker.createMediaStreamDestination();
      destination.channelCount=1;
      delay.connect(destination);
      stream=destination.stream;
      const track=stream.getAudioTracks()[0],settings=track.getSettings.bind(track);
      track.getSettings=()=>{const result=settings();delete result.latency;return result};
      return stream;
    }
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:microphone}});
    const nativeStart=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(at=0,...rest){
      const result=nativeStart.call(this,at,...rest);
      if(this.context!==speaker||!this.buffer||!stream)return result;
      if(state.mode==='guide'&&state.scheduled.length===2){
        // Insert exactly one lost packet without introducing a second source onset.
        const pcm=this.buffer.getChannelData(0),rate=this.buffer.sampleRate;
        const cut=Math.round(.015*rate),gap=Math.round(.010*rate);
        const capture=speaker.createBuffer(1,pcm.length+gap,rate),out=capture.getChannelData(0);
        out.set(pcm.subarray(0,cut));out.set(pcm.subarray(cut),cut+gap);
        const echo=speaker.createBufferSource();echo.buffer=capture;echo.connect(delay);nativeStart.call(echo,at);
      }else this.connect(delay);
      if(state.mode!=='guide'){
        const kind=state.mode==='late'?'chord':state.mode,player=speaker.createBufferSource();
        player.buffer=clips[kind];player.connect(delay);
        const offset=recordings?(kind==='chord'?.17:2.325):0;
        nativeStart.call(player,at+(state.mode==='late'?.23:0),offset,.32);
      }
      state.scheduled.push(at);
      return result;
    };
  },recordings);
  await page.goto('/?instrument=guitar&lang=en');
  await ready(page);
  // This integration test checks the actual render clock, delayed acoustic
  // input and grading, not browser autoplay policy. Unlock and warm the
  // virtual native audio device in its own real gesture before the app starts
  // capture and preview concurrently. No clock or analyser samples are mocked.
  await page.evaluate(()=>{
    const button=document.createElement('button');
    button.id='prepareRhythmAudio';
    button.textContent='Prepare audio device';
    button.style.cssText='position:fixed;top:8px;left:8px;z-index:10000';
    button.addEventListener('click',()=>window.rhythmInput.prepare(),{once:true});
    document.body.append(button);
  });
  const prepare=page.locator('#prepareRhythmAudio');
  await prepare.click();
  await expect.poll(()=>page.evaluate(()=>window.rhythmInput.output()),{
    message:'The virtual audio device must have a running native render clock before opening Rhythm',timeout:12000
  }).toMatchObject({prepared:true,prepareError:null,state:'running',trackState:'live',renderTime:expect.any(Number)});
  await prepare.evaluate(button=>button.remove());
  await page.locator('#home [data-go="rhythm"]').click();
  await expect(page.locator('#rhythmMic')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#rhythmPreview')).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>page.evaluate(()=>window.rhythmInput.output())).toMatchObject({ready:true,guideReceived:true,trackState:'live'});
  const intervals=await page.evaluate(()=>{
    const times=window.rhythmInput.scheduled;
    return times.slice(1).map((at,i)=>at-times[i]).sort((a,b)=>a-b);
  });
  // Fresh sessions start on Pulse at 80 BPM, one audible attack every 750 ms.
  expect(intervals[0]).toBeGreaterThanOrEqual(.375);
  expect(intervals[Math.floor(intervals.length/2)]).toBeCloseTo(.75,1);
  const hits=page.locator('#rhythmScore .is-accepted .rhythm-halo'),grade=page.locator('#rhythmFeedback');
  await expect(hits).toHaveCount(0);await expect(grade).toBeHidden();
  const bar=page.locator('.rhythm-repeat-heading'),baseline=(await bar.boundingBox()).y;
  await page.evaluate(()=>window.rhythmInput.mode='chord');
  await expect.poll(()=>page.evaluate(()=>{
    const verdict=document.querySelector('#rhythmFeedback'),bounds=verdict.getBoundingClientRect();
    const repeat=document.querySelector('.rhythm-repeat-heading').getBoundingClientRect();
    const hit=document.querySelector('#rhythmScore .is-accepted .rhythm-halo');
    return {
      grade:verdict.textContent,stroke:hit&&getComputedStyle(hit).stroke,
      aboveRepeatCount:bounds.height>0&&repeat.height>0&&bounds.bottom<=repeat.top+1
    };
  })).toMatchObject({grade:expect.stringMatching(/Excellent|Good/),stroke:'rgb(112, 255, 173)',aboveRepeatCount:true});
  await page.evaluate(()=>window.rhythmInput.mode='late');
  await expect(grade).toHaveAttribute('data-rating','miss');await expect(grade).toHaveCSS('color','rgb(255, 115, 154)');
  await page.evaluate(()=>window.rhythmInput.mode='muted');
  await expect(grade).toHaveAttribute('data-rating','good');await expect(grade).toHaveCSS('color','rgb(112, 255, 173)');
  expect(Math.abs((await bar.boundingBox()).y-baseline)).toBeLessThan(1);
  await expect(page.locator('#rhythmNext')).toHaveAccessibleName('Next exercise');
});

test('Tuner history restores the current rhythm pattern, tempo and microphone choice',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('fretboard-rhythm-microphone','off');
    localStorage.setItem('fretboard-tuner-microphone','off');
  });
  await page.goto('/ukulele/rhythm?lang=en');
  const heading=page.locator('#rhythmHeadingTitle'),tempo=page.locator('#rhythmTempo');
  await tempo.selectOption('100');
  await page.locator('#rhythmNext').click();
  await expect(heading).toHaveText('Simple folk');
  const tuner=page.locator('.tuner-dialog');
  await page.locator('#rhythmTuner').click();await expect(tuner).toBeVisible();
  await page.goBack();await expect(tuner).toBeHidden();
  await expect(heading).toBeVisible();await expect(heading).toHaveText('Simple folk');
  await page.goForward();await expect(tuner).toBeVisible();
  await tuner.locator('.ui-modal-close').click();await expect(tuner).toBeHidden();
  await expect(heading).toBeVisible();await expect(heading).toHaveText('Simple folk');
  await expect(page.locator('#rhythmTuner')).toBeFocused();
  await expect(tempo).toHaveValue('100');
  await expect(page.locator('#rhythmMic')).toHaveAttribute('aria-checked','false');
  await expect(page).toHaveURL(/\/ukulele\/rhythm\?lang=en$/);
});
