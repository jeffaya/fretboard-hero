const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const echo=require('../core/routine-echo.js');
const {runtime,capture}=require('./echo-fixtures.cjs');
for(const timestamps of [true,false,'future'])test(`Audible strokes land on the visual beat across output latency and late frames (timestamps=${timestamps})`,async()=>{
 const outputLatency=.18,baseLatency=.02,latencyMs=200;
 const r=runtime(48000,{outputLatency,baseLatency,timestamps});
 await r.audio.open();
 for(let frame=1000;frame<3200;frame+=32){
  r.setTime(frame+14); // the animation callback runs after its timestamp
  r.audio.schedule({division:1,slots:[{}]},{position:(frame-1000)/500,beatMs:500},frame);
 }
 const audible=r.sources.map(source=>Math.round(source.at*1000+latencyMs));
 assert.deepEqual(audible,[1500,2000,2500,3000,3500]);
});
for(const rate of [44100,48000])for(const mute of [undefined,'palm','percussive'])test(`Known ${mute||'open'} speaker output is rejected at ${rate} Hz, including delay, gain and reflections`,async()=>{
 const r=runtime(rate);await r.audio.open();r.audio.schedule({division:1,slots:[{mute}]},{beatMs:750,position:0});
 const pcm=r.sources[0].buffer.getChannelData(0);
 for(const delay of [0,27.4,95,280])for(const reflection of [false,true]){
  const now=1000+delay+65;r.setTime(now);const reference=r.audio.reference(now);
  const result=echo.analyze(capture(pcm,rate,{now,delay,reflection}),rate,reference);
  assert.equal(result.guideOnly,true,`${delay}ms reflection=${reflection}`);
  assert.notEqual(result.delayMs,null);
  assert.ok(Math.abs(result.delayMs-delay)<3,`${result.delayMs} vs ${delay}ms`);
 }
});
for(const rate of [44100,48000])test(`Real chords and muted guitar hits remain eligible on exactly the guide beat at ${rate} Hz`,async()=>{
 const r=runtime(rate);await r.audio.open();r.audio.schedule({division:1,slots:[{}]},{beatMs:750,position:0});
 const pcm=r.sources[0].buffer.getChannelData(0),reference=r.audio.reference(1125);
 for(const guitar of [.025,.08])for(const percussive of [false,true]){
  const samples=capture(pcm,rate,{now:1125,delay:60,guitar,percussive,reflection:true});
  assert.equal(echo.analyze(samples,rate,reference).guideOnly,false,`guitar=${guitar}, muted=${percussive}`);
 }
 assert.equal(echo.analyze(capture(pcm,rate,{now:1125,delay:60,gain:0,guitar:.02}),rate,reference).guideOnly,false);
 assert.equal(echo.analyze(capture(pcm,rate,{now:1125,guitar:.02}),rate,null).guideOnly,false);
});
test('Reference retains audible tails after pause but excludes future canceled strokes and expires',async()=>{
 const r=runtime();await r.audio.open();r.audio.schedule({division:1,slots:[{}]},{beatMs:750,position:0});
 const pcm=r.sources[0].buffer.getChannelData(0);r.setTime(1100);r.audio.close();
 assert.equal(echo.analyze(capture(pcm,48000,{now:1125,delay:60}),48000,r.audio.reference(1125)).guideOnly,true);
 assert.equal(r.audio.reference(2000),null);
 const other=runtime();await other.audio.open();other.audio.schedule({division:1,slots:[{}]},{beatMs:750,position:-.1});other.audio.close();
 assert.equal(other.audio.reference(1200),null);
});
test('Guide identification survives the playback device detaching the AudioBuffer channel',async()=>{
 const r=runtime();await r.audio.open();r.audio.schedule({division:1,slots:[{}]},{beatMs:750,position:0});
 const channel=r.sources[0].buffer.getChannelData(0);
 const played=structuredClone(channel,{transfer:[channel.buffer]});assert.equal(channel.length,0);
 const now=1240,delay=175,samples=capture(played,48000,{now,delay});
 const match=echo.analyze(samples,48000,r.audio.reference(now));
 assert.equal(match.guideOnly,true);assert.ok(Math.abs(match.delayMs-delay)<2);
});

for(const rate of [44100,48000])for(const interrupted of [false,true])test(
  `Recognize the emitted guide with ${interrupted?'an inserted 10 ms packet of silence':'a delayed capture outside the calibration window'} at ${rate} Hz`,async()=>{
    const r=runtime(rate);await r.audio.open();
    r.audio.schedule({division:1,slots:[{}]},{beatMs:750,position:0});
    const pcm=r.sources[0].buffer.getChannelData(0),start=1000,delay=interrupted?175:665;
    const frameEnd=start+delay+40,reference=r.audio.reference(frameEnd);
    const strokes=[{data:pcm,rate,start,end:start+pcm.length/rate*1000}];
    for(const guitar of ['none','chord','muted']){
      const samples=capture(pcm,rate,{now:frameEnd,delay,noise:0,guitar:guitar==='none'?0:.025,percussive:guitar==='muted'});
      if(interrupted){
        const gap=Math.round(rate*.010),from=samples.length-Math.round(rate*.025);
        samples.copyWithin(from+gap,from);samples.fill(0,from,from+gap);
      }
      const result=echo.analyze(samples,rate,reference,strokes);
      assert.equal(result.guideOnly,guitar==='none',guitar);
      if(!interrupted)assert.equal(result.delayMs,null);
    }
  }
);

test('A truncated guide packet must match an emitted stroke and leave simultaneous guitar eligible',()=>{
  const rate=44100,start=1000,now=1705,delay=665;
  const strokes=[0,2].map(variant=>{
    const data=echo.render({},rate,variant);return {start,end:start+data.length*1000/rate,rate,data};
  });
  for(const guitar of ['none','chord','muted']){
    const samples=capture(strokes[0].data,rate,{now,delay,noise:0,guitar:guitar==='none'?0:.025,percussive:guitar==='muted'});
    samples.fill(0,samples.length-Math.round(rate*.014));
    const result=echo.analyze(samples,rate,null,strokes);
    assert.equal(result.guideOnly,guitar==='none',guitar);
    assert.equal(result.delayMs,null);
    assert.equal(echo.analyze(samples,rate,null,strokes.slice(1)).guideOnly,false);
  }
});

test('A stalled render clock cannot stack distinct beats at the same audio sample',async()=>{
  const r=runtime();r.setRenderTime(1);await r.audio.open();
  const pattern={division:2,slots:[{},null,{},null,{},null,{},null]};
  for(let elapsed=0;elapsed<=3900;elapsed+=20){
    r.setTime(1000+elapsed);r.setRenderTime(1+Math.max(0,elapsed-1200)/1000);
    r.audio.schedule(pattern,{position:elapsed/750,beatMs:750},1000+elapsed);
  }
  const times=r.sources.map(source=>source.at);
  assert.ok(times.length>=4,'playback resumes when the audio clock advances');
  for(let i=1;i<times.length;i++)assert.ok(times[i]-times[i-1]>=.375,`bunched beats: ${times}`);
  assert.ok(Math.abs(times.at(-1)-times.at(-2)-.75)<.001);
});

test('Mic packet resampling and a replayed render quantum do not create a guitar attack',()=>{
  const rate=44100,data=echo.render({},rate,2),stroke={start:0,end:data.length/rate*1000,rate,data};
  for(const guitar of ['none','chord','muted']){
    const source=capture(data,rate,{now:1700,delay:660,noise:0,guitar:guitar==='none'?0:.025,percussive:guitar==='muted'});
    const frame=source.slice(-Math.ceil(rate*.09)),at=frame.length-1000,block=128;
    const repeated=frame.slice();
    repeated.copyWithin(at+block,at);
    repeated.set(frame.subarray(at-block,at),at);
    const resampled=repeated.map((v,i)=>.5*v+.5*(repeated[i-1]||0));
    const result=echo.analyze(resampled,rate,null,[stroke]);
    assert.equal(result.guideOnly,guitar==='none',guitar);
    assert.equal(result.delayMs,null);
  }
});

test('Measure the speaker delay through a simultaneous loud chord without calibrating from guitar alone',async()=>{
  const rate=48000,r=runtime(rate);await r.audio.open();
  r.audio.schedule({division:1,slots:[{}]},{beatMs:750,position:0});
  const pcm=r.sources[0].buffer.getChannelData(0),now=1225,delay=185,reference=r.audio.reference(now);
  for(const gain of [0,.6]){
    const samples=capture(pcm,rate,{now,delay,gain,guitar:0,noise:0});
    for(let i=0;i<samples.length;i++){
      const age=(now-1000-delay)/1000-(samples.length-i)/rate;
      if(age>=0)samples[i]+=.04*(Math.sin(2*Math.PI*110*age)+Math.sin(2*Math.PI*164.81*age)+Math.sin(2*Math.PI*261.63*age))*Math.exp(-11*age);
    }
    const result=echo.analyze(samples,rate,reference);
    assert.equal(result.guideOnly,false);
    if(gain)assert.ok(result.delayMs!==null&&Math.abs(result.delayMs-delay)<2,`measured ${result.delayMs} ms`);
    else assert.equal(result.delayMs,null);
  }
});
