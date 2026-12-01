const {test,expect,ready}=require('./fixtures.cjs');

const instruments={
  guitar:[82.40689,110,146.83238,195.99772,246.94165,329.62756],
  'bass-4':[41.20344,55,73.41619,97.99886],
  ukulele:[391.99544,261.62557,329.62756,440],
};

for(const [instrument,frequencies] of Object.entries(instruments)){
  test(`Tuner follows ${instrument} strings and reports measured detuning`,async({page})=>{
    await page.addInitScript(()=>{
      const getUserMedia=async()=>{
        const context=new AudioContext(),source=context.createOscillator();
        const level=context.createGain(),mic=context.createMediaStreamDestination();
        source.setPeriodicWave(context.createPeriodicWave(new Float32Array(4),Float32Array.of(0,.12,1,.08)));
        level.gain.value=0;
        source.connect(level);level.connect(mic);source.start();await context.resume();
        window.playString=hz=>{source.frequency.value=hz;level.gain.value=.5};
        return mic.stream;
      };
      Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia},configurable:true});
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
