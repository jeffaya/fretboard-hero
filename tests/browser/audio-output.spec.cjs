const {test,expect}=require('./fixtures.cjs');

test('The rhythm preview plays a stroke through the browser audio output',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('fretboard-rhythm-microphone','off');
    window.playedRhythmStroke=false;
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(destination,...channels){
      const result=connect.call(this,destination,...channels);
      if(this instanceof AudioBufferSourceNode&&destination===this.context.destination){
        this.addEventListener('ended',()=>{
          if(this.context.state==='running'&&this.buffer.getChannelData(0).some(sample=>sample!==0)){
            window.playedRhythmStroke=true;
          }
        },{once:true});
      }
      return result;
    };
  });
  await page.goto('/?instrument=guitar&lang=en');
  await page.locator('#home [data-go="rhythm"]').click();
  const preview=page.locator('#rhythmPreview');
  await expect(preview).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>page.evaluate(()=>window.playedRhythmStroke)).toBe(true);
  await preview.click();
  await expect(preview).toHaveAttribute('aria-pressed','false');
});
