const {test,expect}=require('./fixtures.cjs');
const fs=require('node:fs');

// Optional original IDMT recordings for desktop audio QA. CI uses local synthesized strokes.
const recordings=process.env.RHYTHM_QA_CHORD&&process.env.RHYTHM_QA_MUTED?{
  chord:fs.readFileSync(process.env.RHYTHM_QA_CHORD).toString('base64'),
  muted:fs.readFileSync(process.env.RHYTHM_QA_MUTED).toString('base64')
}:null;

test('Speaker guide and delayed guitar reach the live microphone analyser and only played strokes earn rings',async({page})=>{
  await page.addInitScript(recordings=>{
    const Context=window.AudioContext||window.webkitAudioContext;
    let input,stream,delay;
    const clips={},state=window.rhythmInput={mode:'guide',emitted:0};
    async function microphone(){
      if(stream)return stream;
      input=new Context();
      const destination=input.createMediaStreamDestination();
      delay=input.createDelay(1);delay.delayTime.value=.175;delay.connect(destination);
      for(const kind of ['chord','muted']){
        if(recordings){
          const bytes=Uint8Array.from(atob(recordings[kind]),c=>c.charCodeAt(0));
          clips[kind]=await input.decodeAudioData(bytes.buffer);
        }else{
          const rate=input.sampleRate,buffer=input.createBuffer(1,Math.ceil(rate*.32),rate);
          const data=buffer.getChannelData(0);let seed=123;
          for(let i=0;i<data.length;i++){
            const t=i/rate;seed=seed*16807%2147483647;
            data[i]=kind==='muted'?.11*(seed/2147483647*2-1)*Math.exp(-42*t):
              .045*(Math.sin(2*Math.PI*110*t)+Math.sin(2*Math.PI*164.81*t)+Math.sin(2*Math.PI*261.63*t))*Math.exp(-11*t);
          }
          clips[kind]=buffer;
        }
      }
      stream=destination.stream;
      const track=stream.getAudioTracks()[0],settings=track.getSettings.bind(track);
      track.getSettings=()=>{const result=settings();delete result.latency;return result};
      input.resume().catch(()=>{});
      return stream;
    }
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:microphone}});
    const nativeStart=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(at=0,...rest){
      const result=nativeStart.call(this,at,...rest);
      if(!input||this.context===input||!this.buffer||!stream)return result;
      input.resume().catch(()=>{});
      const stamp=this.context.getOutputTimestamp?.();
      const until=stamp?.performanceTime>0?(stamp.performanceTime-performance.now())/1000+at-stamp.contextTime:
        at-this.context.currentTime+(this.context.outputLatency||0)+(this.context.baseLatency||0);
      const when=input.currentTime+Math.max(0,until),guide=input.createBufferSource();
      guide.buffer=this.buffer;guide.connect(delay);nativeStart.call(guide,when);
      if(state.mode!=='guide'){
        const kind=state.mode==='late'?'chord':state.mode,player=input.createBufferSource();
        player.buffer=clips[kind];player.connect(delay);
        const offset=recordings?(kind==='chord'?.17:2.325):0;
        nativeStart.call(player,when+(state.mode==='late'?.23:0),offset,.32);
      }
      state.emitted++;
      return result;
    };
  },recordings);
  await page.goto('/?instrument=guitar&lang=en');
  await page.locator('#home [data-go="routine"]').click();
  await page.locator('#routineSteps button').last().click();
  await expect(page.locator('#routineMic')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#routineRhythmPreview')).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>page.evaluate(()=>window.rhythmInput.emitted)).toBeGreaterThanOrEqual(5);
  const hits=page.locator('#routineRhythmScore .is-accepted .rhythm-halo'),grade=page.locator('#routineRhythmFeedback');
  await expect(hits).toHaveCount(0);await expect(grade).toBeHidden();
  const bar=page.locator('.routine-repeat-heading'),baseline=(await bar.boundingBox()).y;
  await page.evaluate(()=>window.rhythmInput.mode='chord');
  await expect(grade).toHaveText(/Excellent|Good/);await expect(hits.first()).toHaveCSS('stroke','rgb(112, 255, 173)');
  const verdict=await grade.boundingBox();expect(verdict.y+verdict.height).toBeLessThanOrEqual(baseline+1);
  await page.evaluate(()=>window.rhythmInput.mode='late');
  await expect(grade).toHaveAttribute('data-rating','miss');await expect(grade).toHaveCSS('color','rgb(255, 115, 154)');
  await page.evaluate(()=>window.rhythmInput.mode='muted');
  await expect(grade).toHaveAttribute('data-rating','good');await expect(grade).toHaveCSS('color','rgb(112, 255, 173)');
  expect(Math.abs((await bar.boundingBox()).y-baseline)).toBeLessThan(1);
  await expect(page.locator('#routineNext')).toHaveAccessibleName('Next exercise');
});
