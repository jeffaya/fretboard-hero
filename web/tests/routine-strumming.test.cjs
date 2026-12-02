const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const rhythm=require('../core/routine-rhythm.js'),{defaults}=require('../core/routine-patterns.js');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
class Node{
 constructor(){this.children=[];this.events={};this.attrs={};this.style={};this.classes=new Set();this.classList={contains:k=>this.classes.has(k),toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)};this.textContent='';this.parentElement={clientWidth:900}}
 append(...children){this.children.push(...children)}replaceChildren(){this.children=[]}setAttribute(k,v){this.attrs[k]=v}addEventListener(k,f){this.events[k]=f}scrollIntoView(){}
}
function runtime(open=async()=>true,playback=null){
 const nodes=new Map(),root={querySelector:s=>{if(!nodes.has(s))nodes.set(s,new Node());return nodes.get(s)}},events={},frames=new Map();let id=0,now=0,progress,completed=0,tuner=false;
 const scheduled=[],audio=playback||{open,close(){},stop(){},schedule(_,s){scheduled.push(s)}};
 const document={hidden:false,createElement:()=>new Node(),createElementNS:()=>new Node(),querySelector:()=>tuner,addEventListener:(name,f)=>events[name]=f};
 const c={window:{FretboardControls:{compactLayout:{matches:false}}},document,RoutineRhythm:rhythm,RoutineEcho:require('../core/routine-echo.js'),RoutineRhythmAudio:{create:()=>audio},performance:{now:()=>now},requestAnimationFrame:f=>{frames.set(++id,f);return id},cancelAnimationFrame:id=>frames.delete(id)};
 vm.createContext(c);vm.runInContext(fs.readFileSync(require.resolve('../core/routine-strumming.js'),'utf8'),c);
 const exercise={strumming:true,patterns:defaults()},controller=c.window.RoutineStrumming.create({root,onProgress:(index,p)=>progress={index,...p},onComplete:()=>completed++,onRepeat(){},onAudioReset(){}});
 controller.update(exercise,0,true);
 return {nodes,controller,exercise,audio,scheduled,document,events,get progress(){return progress},get completed(){return completed},setTime(t){now=t},setTuner(value){tuner=value},frame(t){now=t;for(const [id,f] of [...frames]){frames.delete(id);f(t)}},click(s){return nodes.get(s).events.click()}};
}
test('Listen shares the practice clock and accepts live grades; toggling sound preserves phase and hits',async()=>{
 const r=runtime();await settle();
 assert.equal(r.scheduled[0].position,0);assert.equal(r.scheduled[0].slot,0);
 assert.equal(r.progress.clock.snapshot(0).paused,false);
 assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Pause');
 r.controller.attack(0,0);assert.equal(r.nodes.get('#routineRhythmFeedback').hidden,false);
 assert.equal(r.nodes.get('#routineRhythmGrade').textContent,'Excellent');
 r.setTime(900);const before=r.progress.clock.snapshot(900).position;
 await r.click('#routineRhythmPreview');assert.equal(r.progress.clock.snapshot(900).position,before);
 assert.equal(r.nodes.get('#routineRhythmPreview').attrs['aria-pressed'],'false');
 r.controller.attack(750,900);r.setTime(1500);await r.click('#routineRhythmPreview');
 assert.equal(r.scheduled.at(-1).position,2);
 r.controller.attack(1500,1500);r.controller.attack(2250,2250);r.progress.clock.tick(3101);
 assert.equal(r.progress.clock.snapshot(3101).successes,1);
});
test('Listening alone keeps looping without awarding grades or repeats',async()=>{
 const r=runtime();await settle();
 for(let now=100;now<=20000;now+=100)r.frame(now);
 assert.ok(r.scheduled.length>100);assert.equal(r.progress.clock.snapshot(20000).successes,0);
 assert.equal(r.nodes.get('#routineRhythmFeedback').hidden,true);assert.equal(r.completed,0);
 assert.equal(r.progress.index,0);assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Pause');
});
test('Unavailable audio leaves practice running and shows the error',async()=>{
 const r=runtime(async()=>false);await settle();
 assert.equal(r.progress.clock.snapshot(0).paused,false);assert.equal(r.nodes.get('#routinePatternHelp').textContent,'Audio preview unavailable.');
 assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Listen');
});
test('A late preview opening after navigation cannot start playback',async()=>{
 let resolve;const r=runtime(()=>new Promise(done=>resolve=done));
 r.controller.stop();resolve(true);await settle();
 assert.equal(r.scheduled.length,0);assert.equal(r.progress.clock.snapshot(0).paused,true);
});
test('A browser waiting for a gesture leaves Listen usable and ignores the superseded opening',async()=>{
 let resolve;const r=runtime(()=>new Promise(done=>resolve=done));
 assert.ok(!r.nodes.get('#routineRhythmPreview').disabled);assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Listen');
 r.controller.attack(0,0);assert.equal(r.nodes.get('#routineRhythmFeedback').hidden,false);
 r.setTime(1500);
 r.audio.open=async()=>true;await r.click('#routineRhythmPreview');resolve(true);await settle();
 assert.equal(r.scheduled.length,1);assert.equal(r.scheduled[0].position,2);assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Pause');
});
test('Changing tempo during Listen keeps the example audible and preserves successful practice repeats',async()=>{
 const r=runtime();await settle();
 for(let i=0;i<4;i++)r.progress.clock.attack(i*750);r.progress.clock.tick(3101);r.setTime(3200);
 r.nodes.get('#routineTempo').events.change({target:{value:'120'}});
 assert.equal(r.progress.clock.snapshot(3200).successes,1);assert.equal(r.progress.clock.snapshot(3200).paused,false);assert.equal(r.progress.clock.snapshot(3200).beatMs,500);
 assert.equal(r.scheduled.at(-1).beatMs,500);assert.equal(r.scheduled.at(-1).position,r.progress.clock.snapshot(3200).position);assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Pause');
 await r.click('#routineRhythmPreview');assert.equal(r.progress.clock.snapshot(3200).paused,false);
});
test('Background and tuner stop the example; returning resumes only visual practice after the tuner closes',async()=>{
 const r=runtime();await settle();r.setTime(1000);r.setTuner(true);r.click('#routineTuner');
 r.document.hidden=true;r.events.visibilitychange();r.setTime(10000);r.document.hidden=false;r.events.visibilitychange();
 assert.equal(r.progress.clock.snapshot(10000).paused,true);
 r.setTuner(false);r.events.close({target:{classList:{contains:()=>true}}});
 assert.equal(r.progress.clock.snapshot(10000).paused,false);assert.equal(r.progress.clock.snapshot(10000).position,1000/750);
 assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Listen');
});
test('Redraws preserve playback and Pause; revisiting a practiced pattern does not restart its example',async()=>{
 let opens=0;const r=runtime(async()=>{opens++;return true});await settle();
 r.controller.update(r.exercise,0,false,r.progress);assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Pause');assert.equal(opens,1);
 await r.click('#routineRhythmPreview');r.controller.update(r.exercise,0,true,r.progress);r.controller.update(r.exercise,0,true,r.progress);
 assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Listen');assert.equal(opens,1);
 r.controller.stop();r.controller.update(r.exercise,0,true,r.progress);await settle();
 assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Listen');assert.equal(opens,1);assert.equal(r.progress.clock.snapshot(0).paused,false);
});
test('Three complete repeats played over Listen advance each pattern and finish the exercise',async()=>{
 const r=runtime();let now=0;
 for(let index=0;index<3;index++){
  await settle();assert.equal(r.nodes.get('#routineRhythmPreview').textContent,'Pause');
  const pattern=r.exercise.patterns[index],start=now;
  for(let repeat=0;repeat<3;repeat++){
   for(let slot=0;slot<pattern.slots.length;slot++){
    const at=start+(repeat*pattern.beats+slot/pattern.division)*750;
    while(now<at){now=Math.min(at,now+100);r.frame(now)}
    if(pattern.slots[slot])r.controller.attack(at,at);
   }
   const end=start+(repeat+1)*pattern.beats*750+101;
   while(now<end){now=Math.min(end,now+100);r.frame(now)}
   if(repeat<2){assert.equal(r.progress.index,index);assert.equal(r.nodes.get('#routineRepeatCount').textContent,`${repeat+1} / 3`)}
  }
  assert.equal(r.progress.index,index+1);
 }
 assert.equal(r.completed,1);
});


for(const instrument of ['guide only','chord','muted strings'])test(`Grading against audible guide with independent capture and playback delays: ${instrument}`,async()=>{
 const outputLatency=.18,inputLatencyMs=105,guitar=instrument!=='guide only';
 const {runtime:playbackRuntime}=require('./echo-fixtures.cjs'),playback=playbackRuntime(48000,{outputLatency});playback.setTime(0);
 const r=runtime(async()=>true,playback.audio);await settle();
 const c={window:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../core/routine-guide.js'),'utf8'),c);const gate=c.window.RoutineGuide.createStrumGate();
 const rate=48000,track=new Float32Array(rate*11),window=new Float32Array(16384);let emitted=0,attacks=0;
 let seed=501,sawGrade=false;
 if(guitar)for(let stroke=0;stroke<16;stroke++){
  const start=Math.round(stroke*750*rate/1000);
  for(let i=0;i<rate*.2&&start+i<track.length;i++){
   const t=i/rate;let value=0;for(const f of [110,164.81,220,261.63,329.63])value+=.035*Math.sin(2*Math.PI*f*t)*Math.exp(-t*14);
   seed=seed*16807%2147483647;
   track[start+i]+=instrument==='chord'?value:.09*(seed/2147483647*2-1)*Math.exp(-t*45);
  }
 }
 for(let now=0;now<=9300;now+=20){
  playback.setTime(now);r.frame(now);
  while(emitted<playback.sources.length){
   const source=playback.sources[emitted++],pcm=source.buffer.getChannelData(0),start=Math.round((source.at+outputLatency+.004)*rate);
   for(let i=0;i<pcm.length&&start+i<track.length;i++)track[start+i]+=.6*pcm[i];
  }
  const capturedAt=now-inputLatencyMs,end=Math.max(0,Math.round(capturedAt*rate/1000));
  window.fill(0);const start=Math.max(0,end-window.length);window.set(track.subarray(start,end),Math.max(0,window.length-end));
  gate.update({samples:window,sampleRate:rate,now,refractory:r.controller.refractory,onAttack:at=>{attacks++;r.controller.captureAttack(at,now)}});
  r.controller.processInput({samples:window,sampleRate:rate,now,capturedAt});
  if(!guitar){assert.equal(r.nodes.get('#routineRhythmFeedback').hidden,true,`false grade at ${now}`);assert.equal(r.progress.clock.snapshot(now).successes,0)}
  else if(!r.nodes.get('#routineRhythmFeedback').hidden){
   sawGrade=true;assert.equal(r.nodes.get('#routineRhythmGrade').textContent,'Excellent');
  }
 }
 assert.ok(attacks>=10,`expected audible attacks, got ${attacks}`);assert.equal(sawGrade,guitar);assert.equal(r.progress.index,guitar?1:0);
});

test('A delayed microphone callback grades the buffered attack at its original time',async()=>{
 const {runtime:playbackRuntime,capture}=require('./echo-fixtures.cjs'),playback=playbackRuntime();
 playback.setTime(0);const r=runtime(async()=>true,playback.audio);await settle();
 playback.setTime(640);r.frame(640);playback.setTime(750);r.frame(750);
 const pcm=playback.sources.at(-1).buffer.getChannelData(0);
 r.controller.captureAttack(750,775);
 const now=910,samples=capture(pcm,48000,{now,start:750,delay:0,guitar:.08});
 r.controller.processInput({samples,sampleRate:48000,now});
 assert.equal(r.nodes.get('#routineRhythmFeedback').hidden,false);
 assert.equal(r.nodes.get('#routineRhythmGrade').textContent,'Excellent');
});

test('Only accepted arrows get rings, through redraws, early downbeats and repeat boundaries',async()=>{
 const r=runtime();await settle();
 const ringSlots=()=>r.nodes.get('#routineRhythmScore').children.filter(n=>n.attrs.class==='rhythm-slot')
  .flatMap((n,i)=>n.classes.has('is-accepted')?[i]:[]);
 r.controller.attack(750,750);assert.deepEqual(ringSlots(),[2]);
 const feedback=r.nodes.get('#routineRhythmFeedback');
 assert.equal(feedback.attrs['data-rating'],'good');
 r.controller.attack(1125,1125);assert.deepEqual(ringSlots(),[2]);assert.equal(feedback.attrs['data-rating'],'miss');
 r.controller.attack(1600,1600);assert.deepEqual(ringSlots(),[2,4]);assert.equal(feedback.attrs['data-rating'],'close');
 r.setTime(2000);r.controller.update(r.exercise,0,true,r.progress);assert.deepEqual(ringSlots(),[2,4]);
 r.controller.attack(2980,2980);assert.deepEqual(ringSlots(),[0,2,4]);
 r.frame(3010);assert.deepEqual(ringSlots(),[0]);
 r.controller.update(r.exercise,0,false);assert.deepEqual(ringSlots(),[]);assert.ok(feedback.hidden);
});

for(const reportedMs of [0,280])test(`Speaker leakage measures 175 ms of real capture delay with ${reportedMs} ms reported`,async()=>{
 const {runtime:playbackRuntime,capture}=require('./echo-fixtures.cjs');
 const playback=playbackRuntime();playback.setTime(0);
 const r=runtime(async()=>true,playback.audio);await settle();
 const beat=750,delay=175,rate=48000;
 for(let i=1;i<=5;i++){
  const target=i*beat;
  playback.setTime(target-100);r.setTime(target-100);
  playback.audio.schedule(r.exercise.patterns[0],r.progress.clock.snapshot(target-100),target-100);
  const source=playback.sources.at(-1),start=source.at*1000;
  const offset=i===5?200:0,at=target+delay+offset,now=at+65;
  const pcm=source.buffer.getChannelData(0);
  const playing=i>=3||reportedMs===280;
  const samples=capture(pcm,rate,{now,start,delay:delay+offset,gain:i===5?0:.6,guitar:playing?.025:0});
  r.setTime(at+20);r.controller.captureAttack(at,at+20);
  r.setTime(now);r.controller.processInput({samples,sampleRate:rate,now,capturedAt:now-reportedMs});
  if(!playing)assert.ok(r.nodes.get('#routineRhythmFeedback').hidden);
  else if(i>=2)assert.equal(r.nodes.get('#routineRhythmGrade').textContent,i===5?'Too late':'Excellent');
 }
});

test('A pending attack whose confirmation frame is silent leaves the verdict hidden',async()=>{
  const {runtime:playbackRuntime}=require('./echo-fixtures.cjs');
  const playback=playbackRuntime();playback.setTime(0);
  const r=runtime(async()=>true,playback.audio);await settle();
  playback.setTime(640);r.frame(640);playback.setTime(750);r.frame(750);
  r.controller.captureAttack(920,940);
  r.controller.processInput({samples:new Float32Array(16384),sampleRate:48000,now:972});
  assert.equal(r.nodes.get('#routineRhythmFeedback').hidden,true);
});
