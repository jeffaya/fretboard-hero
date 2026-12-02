const {test}=require('node:test'),assert=require('node:assert/strict');
const {create,DEFAULT_TEMPO}=require('../core/routine-rhythm.js');
const {catalog,practice}=require('../core/routine-patterns.js');
const {createStrumGate}=require('../core/routine-guide.js');
const pulse=catalog[0];
test('Catalogue has ten distinct motifs with a playable stroke in every bar',()=>{
 assert.equal(catalog.length,10);assert.equal(new Set(catalog.map(p=>p.id)).size,10);
 for(const p of catalog){assert.ok([4,8].includes(p.beats));assert.equal(p.slots.length,p.beats*p.division);for(let b=0;b<p.beats/4;b++)assert.ok(p.slots.slice(b*4*p.division,(b+1)*4*p.division).some(Boolean))}
});
test('Each third rhythm is two bars of eighths with a single challenge',()=>{
 const scores={
  'eight-beat-folk':'D- DU D- D- D- DU D- DU',
  'syncopated-pop':'D- DU -U DU D- DU D- D-',
  'one-muted-strum':'D- x- D- DU D- D- D- DU'
 };
 const third=catalog.filter(p=>p.level===2);
 assert.deepEqual(third.map(p=>p.id),Object.keys(scores));
 for(const p of third){
  assert.equal(p.beats,8);assert.equal(p.division,2);
  const notation=p.slots.map(s=>!s?'-':s.mute==='percussive'?'x':s.direction==='up'?'U':'D').join('');
  assert.equal(notation,scores[p.id].replaceAll(' ',''));
  assert.ok(p.slots.every(s=>!s||(!s.accent&&s.mute!=='palm')));
 }
});
test('Returning players keep their rotation and can only review current motifs',()=>{
 let saved=JSON.stringify({round:3,stats:{pop:{attempts:6,successes:0,last:0},syncopated:{attempts:6,successes:0,last:0}}});
 const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value}};
 const chosen=practice(storage).choose();
 assert.deepEqual(chosen.map(p=>p.id),['rock-eighths','pop','syncopated-pop']);
 assert.equal(JSON.parse(saved).round,4);assert.equal(JSON.parse(saved).stats.pop.attempts,6);
});
test('80 BPM starts immediately; all six timing labels use beat percentages',()=>{
 assert.equal(DEFAULT_TEMPO,80);const clock=create({pattern:pulse});assert.equal(clock.snapshot(0).position,0);assert.equal(clock.snapshot(0).slot,0);assert.equal(clock.attack(0).accepted,true);
 for(const [fraction,grade,accepted] of [[-.25,'Too early',false],[-.16,'Early',true],[-.08,'Good',true],[0,'Excellent',true],[.08,'Good',true],[.16,'Late',true],[.25,'Too late',false]]){
  const c=create({pattern:pulse});const r=c.attack(750+fraction*750);assert.equal(r.grade,grade);assert.equal(r.accepted,accepted);
 }
});
for(const tempo of [20,48,80,120])test(`Both edges of the five-percent band earn Excellent at ${tempo} BPM`,()=>{
 const beat=60000/tempo,origin=1789.375;
 for(const offset of [-.05,.05]){
  const c=create({pattern:pulse,tempo,now:origin});
  for(let i=1;i<=16;i++){
   const hit=c.attack(origin+(i+offset)*beat);
   assert.equal(hit.grade,'Excellent');assert.equal(hit.accepted,true);
  }
 }
});
for(const tempo of [20,48,80,120])for(const pattern of catalog)test(`${pattern.id} completes only after three full motif repeats at ${tempo} BPM`,()=>{
 const beat=60000/tempo,clock=create({pattern,tempo}),end=pattern.beats*3;
 for(let slot=0;slot<end*pattern.division;slot++){
  const p=slot/pattern.division,stroke=pattern.slots[slot%pattern.slots.length];
  if(stroke){const hit=clock.attack((p+.04)*beat);assert.equal(hit.accepted,true);assert.equal(hit.grade,'Excellent');assert.equal(clock.attack((p+.045)*beat).accepted,false)}
  assert.equal(clock.tick((p+.06)*beat),false);
 }
 assert.equal(clock.tick(end*beat+101),true);assert.equal(clock.snapshot(end*beat+101).successes,3);assert.equal(clock.tick(1e9),false);
});
test('Successful repeats accumulate through failures; silence and extra offbeat strokes do not auto-complete',()=>{
 const results=[],c=create({pattern:pulse,onRepeat:s=>results.push(s)}),beat=750;
 for(let bar=0;bar<5;bar++){
  if(bar!==1&&bar!==3)for(let i=0;i<3;i++)c.attack((bar*4+i)*beat);
  c.tick(((bar+1)*4)*beat+101);
 }
 assert.deepEqual(results,[true,false,true,false,true]);assert.equal(c.snapshot(70000).finished,true);
 const silent=create({pattern:pulse});silent.tick(100000);assert.equal(silent.snapshot(100000).successes,0);assert.equal(silent.snapshot(100000).finished,false);
 const busy=create({pattern:pulse});for(let i=0;i<32;i++)busy.attack((i/2)*beat);busy.tick(20*beat);assert.equal(busy.snapshot(20*beat).successes,0);
});
test('Pause, tempo, microphone changes and stalled frames preserve phase and completed repeats',()=>{
 const c=create({pattern:pulse});for(let i=0;i<4;i++)c.attack(i*750);c.tick(3101);const before=c.snapshot(3200).position;
 c.pause(3200);assert.equal(c.snapshot(55000).position,before);c.setTempo(120,55000);c.resume(60000);assert.equal(c.snapshot(60000).position,before);
 c.shift(9000);assert.equal(c.snapshot(69000).position,before);c.setGuided(false,69000);assert.equal(c.attack(70000),null);assert.equal(c.snapshot(70000).successes,1);
 c.setGuided(true,70500);assert.equal(c.snapshot(70500).successes,1);
});
test('Re-enabling the microphone discards the entire partly unmonitored eight-beat motif',()=>{
 const pattern=catalog.find(p=>p.beats===8),c=create({pattern,guided:false}),beat=750;
 c.setGuided(true,5*beat);
 for(let i=5*pattern.division;i<pattern.slots.length;i++)if(pattern.slots[i]){
  const hit=c.attack(i/pattern.division*beat);assert.equal(hit?.grade,'Excellent');assert.equal(hit.accepted,true);
 }
 c.tick(8*beat+101);assert.equal(c.snapshot(8*beat+101).successes,0);
 for(let i=0;i<pattern.slots.length;i++)if(pattern.slots[i])c.attack((8+i/pattern.division)*beat);
 c.tick(16*beat+101);assert.equal(c.snapshot(16*beat+101).successes,1);
});
test('Practice repeats motifs, covers all ten, reviews difficulties and persists despite unavailable storage',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};let p=practice(storage);const first=p.choose().map(p=>p.id);assert.deepEqual(p.choose().map(p=>p.id),first);
 const seen=new Set(first);for(let i=0;i<20;i++){p=practice(storage);for(const chosen of p.choose()){seen.add(chosen.id);p.record(chosen.id,chosen.id!=='pop')}}assert.equal(seen.size,10);
 const blocked=practice({getItem(){throw Error()},setItem(){throw Error()}});assert.equal(blocked.choose().length,3);assert.doesNotThrow(()=>blocked.record('pulse',true));
});
for(const rate of [44100,48000])test(`Onset detector recognizes fast pitchless muted strums without double-counting sustain (${rate} Hz)`,()=>{
 // Keep the demanding sixteenth-note detector fixture independent of the teaching catalogue.
 const pattern={beats:8,division:4,slots:[...'D-DU DUD- D-D- D-DU xxDx DUxU DxDU DxDU'.replaceAll(' ','')].map(s=>s!=='-')};
 const hits=[],gate=createStrumGate(),tempo=120,clock=create({pattern,tempo}),beat=60000/tempo,duration=12,buffer=new Float32Array(Math.ceil(rate*duration));
 let seed=123;const noise=()=>{seed=(seed*16807)%2147483647;return seed/2147483647*2-1};
 const times=[];
 for(let slot=0;slot<64;slot++){if(!pattern.slots[slot%pattern.slots.length])continue;const at=(3+slot/4)*beat;times.push(at);const start=Math.round(at*rate/1000);for(let j=0;j<rate*.08;j++)buffer[start+j]+=noise()*.025*Math.exp(-j/(rate*.018))}
 for(let now=20;now<11500;now+=20){const samples=new Float32Array(16384),end=Math.round(now*rate/1000),start=Math.max(0,end-samples.length);samples.set(buffer.subarray(start,end),samples.length-(end-start));gate.update({samples,sampleRate:rate,now,refractory:clock.refractory,onAttack:at=>hits.push(at)})}
 assert.equal(hits.length,times.length);for(let i=0;i<hits.length;i++)assert.ok(Math.abs(hits[i]-times[i])<=12,`${hits[i]} vs ${times[i]}`);
 const held=createStrumGate(),sustained=[];for(let now=20;now<2000;now+=20){const data=new Float32Array(16384);for(let j=0;j<data.length;j++)data[j]=.02*Math.sin(2*Math.PI*110*(now/1000-(data.length-j)/rate));held.update({samples:data,sampleRate:rate,now,onAttack:at=>sustained.push(at)})}assert.equal(sustained.length,0);
});
