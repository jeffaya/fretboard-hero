const {test,expect,ready,openMenu,home}=require('./fixtures.cjs');
const {checkRhythmMicrophoneRetry}=require('./rhythm-microphone.cjs');

// These are browser-provided input devices. Both getUserMedia and AudioContext
// use their native implementations, including permission checks and track cleanup.
test.use({
  launchOptions:async({browserName,launchOptions},use)=>{
    if(browserName==='chromium'){
      await use({...launchOptions,args:[...(launchOptions.args||[]),'--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
    }else if(browserName==='firefox'){
      await use({...launchOptions,firefoxUserPrefs:{...launchOptions.firefoxUserPrefs,
        'media.navigator.streams.fake':true,'media.navigator.permission.disabled':true}});
    }else await use(launchOptions);
  }
});

test('A granted microphone captures in the tuner and routine and releases both tracks',async({browserName,context,page,baseURL})=>{
  if(browserName!=='firefox')await context.grantPermissions(['microphone'],{origin:baseURL});
  await page.addInitScript(()=>{
    const Context=window.AudioContext||window.webkitAudioContext;
    const connect=Context.prototype.createMediaStreamSource;
    window.capturedTracks=[];
    Context.prototype.createMediaStreamSource=function(stream){
      const source=connect.call(this,stream);
      window.capturedTracks.push(...stream.getAudioTracks());
      return source;
    };
  });
  const tracks=()=>page.evaluate(()=>window.capturedTracks.map(track=>track.readyState));
  await page.goto('/?lang=en');await ready(page);await page.locator('#homeTuner').click();
  const mic=page.locator('.tuner-mic');
  await expect(mic).toHaveAttribute('aria-checked','true');
  await expect(mic).toHaveAttribute('aria-busy','false');
  await expect.poll(tracks).toEqual(['live']);
  await page.locator('.tuner-dialog .ui-modal-close').click();
  await expect.poll(tracks).toEqual(['ended']);
  await openMenu(page,'routine');
  await expect(page.locator('#routineMic')).toHaveAttribute('aria-checked','true');
  await expect(page.locator('#routineMic')).toHaveAttribute('aria-busy','false');
  await expect.poll(tracks).toEqual(['ended','live']);
  await page.locator('#routineMic').click();
  await expect.poll(tracks).toEqual(['ended','ended']);
});

test('Rhythm plays a full bar while the browser microphone is capturing',async({browserName,context,page,baseURL})=>{
  if(browserName!=='firefox')await context.grantPermissions(['microphone'],{origin:baseURL});
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start;
    let speaker,played=0;
    window.guideOutput=()=>({
      fullBar:played>=4,played,state:speaker?.state,renderTime:speaker?.currentTime,
      outputTimestamp:speaker?.getOutputTimestamp?.(),pageTime:performance.now()
    });
    AudioBufferSourceNode.prototype.start=function(...args){
      speaker=this.context;
      this.addEventListener('ended',()=>{played++},{once:true});
      return start.apply(this,args);
    };
  });
  await page.goto('/?instrument=guitar&lang=en');await ready(page);
  await openMenu(page,'rhythm');
  await expect(page.locator('#rhythmMicStatus')).toHaveText('Listening…');
  await expect(page.locator('#rhythmPreview')).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>page.evaluate(()=>window.guideOutput())).toMatchObject({fullBar:true});
  await expect(page.locator('#rhythmMicStatus')).toHaveText('Listening…');
});


test('Android Rhythm retries a denied microphone during playback on a direct link',async({context,page,baseURL},testInfo)=>{
  test.skip(testInfo.project.name!=='android-chromium','Chrome on Android permission recovery');
  await checkRhythmMicrophoneRetry(page,context,baseURL);
});

test('Rhythm uses the track granted by the browser control and releases it when switched off',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='android-chromium','The native microphone control is available in Chromium');
  await page.addInitScript(()=>{
    // Isolate the browser-control path. Its granted track should bypass another capture request.
    window.captureAttempts=0;
    navigator.mediaDevices.getUserMedia=async()=>{
      window.captureAttempts++;
      throw new DOMException('Permission denied','NotAllowedError');
    };
  });
  await page.goto('/guitar/rhythm?lang=en');
  test.skip(!await page.evaluate(()=>typeof window.HTMLMicrophoneElement==='function'),'Microphone element unavailable');
  const microphone=page.locator('#rhythmMic'),status=page.locator('#rhythmMicStatus');
  await microphone.click();
  const control=page.locator('#rhythmMicRecovery microphone');
  await expect(control).toBeVisible();
  const stale=await control.elementHandle();
  await home(page,'rhythm');
  await expect.poll(()=>stale.evaluate(element=>element.isConnected)).toBe(false);

  await page.evaluate(()=>{
    const audio=new AudioContext();
    window.grantedInput={audio,send(element){
      const track=audio.createMediaStreamDestination().stream.getAudioTracks()[0];
      Object.defineProperty(element,'track',{value:track});
      element.dispatchEvent(new Event('track'));
      return track;
    }};
  });
  expect(await stale.evaluate(element=>window.grantedInput.send(element).readyState)).toBe('ended');
  await expect(microphone).toHaveAttribute('aria-checked','false');
  await openMenu(page,'rhythm');
  await expect(control).toBeVisible();
  await control.evaluate(element=>{window.grantedInput.track=window.grantedInput.send(element)});
  await expect(status).toHaveText('Listening…');
  expect(await page.evaluate(()=>window.captureAttempts)).toBe(2);
  await microphone.click();
  await expect(status).toHaveText('Microphone off');
  expect(await page.evaluate(()=>window.grantedInput.track.readyState)).toBe('ended');
  await page.evaluate(()=>window.grantedInput.audio.close());
});
