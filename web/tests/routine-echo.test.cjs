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
