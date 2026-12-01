const {test,expect,ready}=require('./fixtures.cjs');

const instruments={
  guitar:[82.40689,110,146.83238,195.99772,246.94165,329.62756],
  'bass-4':[41.20344,55,73.41619,97.99886],
  ukulele:[391.99544,261.62557,329.62756,440],
};

for(const [instrument,frequencies] of Object.entries(instruments)){
  test(`Tuner follows ${instrument} strings and reports measured detuning`,async({page})=>{
    await page.addInitScript(()=>{
      // Render the pluck through the browser's real oscillator and FFT. CI
      // runners do not need a sound card, autoplay permission or a second
      // real-time clock to transport audio between two contexts.
      const rate=48000;
      let analyser,pcm,fftSize;
      window.playString=async hz=>{
        const offline=new OfflineAudioContext(1,32768,rate);
        const source=offline.createOscillator(),meter=offline.createAnalyser();
        source.setPeriodicWave(offline.createPeriodicWave(new Float32Array(4),Float32Array.of(0,.12,1,.08)));
        source.frequency.value=hz;
        meter.fftSize=fftSize;meter.smoothingTimeConstant=0;
        source.connect(meter);meter.connect(offline.destination);source.start();
        const buffer=await offline.startRendering();
        pcm=buffer.getChannelData(0);analyser=meter;
      };
      // Only the capture device and its clock are virtual. The microphone
      // lifecycle, frame sampling, detector, smoothing and UI run normally.
      class CaptureContext extends EventTarget{
        sampleRate=rate;
        state='running';
        destination={};
        async resume(){}
        async close(){this.state='closed'}
        createMediaStreamSource(){return {connect(){},disconnect(){}}}
        createGain(){return {gain:{value:0},connect(){},disconnect(){}}}
        createAnalyser(){
          return {
            set fftSize(value){fftSize=value},
            connect(){},disconnect(){},
            getFloatTimeDomainData(out){if(pcm)out.set(pcm.subarray(-out.length));else out.fill(0)},
            getFloatFrequencyData(out){if(analyser)analyser.getFloatFrequencyData(out);else out.fill(-Infinity)},
          };
        }
      }
      window.AudioContext=CaptureContext;
      Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>new MediaStream()},configurable:true});
    });
    await page.goto('/?instrument='+instrument+'&lang=en');await ready(page);
    await page.locator('#homeTuner').click();
    const dialog=page.locator('.tuner-dialog'),status=dialog.locator('.tuner-status');
    const readout=dialog.locator('.tuner-frequency');
    await expect(readout).toHaveText('A4 = 440 Hz');
    await expect(status).toHaveText('Play one open string at a time.');
    const buttons=dialog.locator('.tuner-string');
    for(const [index,hz] of frequencies.entries()){
      await page.evaluate(hz=>window.playString(hz),hz);
      await expect(buttons.nth(index)).toHaveClass(/detected/);
      await expect(status).toHaveText('In tune');
      await expect.poll(async()=>Math.abs(parseFloat(await readout.textContent())-hz)).toBeLessThan(.3);
    }
    await buttons.first().click();
    await expect(buttons.first()).toHaveAttribute('aria-pressed','true');
    for(const cents of [-18,24]){
      await page.evaluate(hz=>window.playString(hz),frequencies[0]*2**(cents/1200));
      await expect(status).toContainText(cents<0?'Too low':'Too high');
      await expect.poll(async()=>{
        const match=/· ([+-]?\d+) cents/.exec(await readout.textContent());
        return match?Math.abs(Number(match[1])-cents):Infinity;
      }).toBeLessThanOrEqual(2);
    }
  });
}
