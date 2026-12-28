const {test}=require('node:test');
const assert=require('node:assert/strict');
const detector=require('../core/key-detector.js');
const mod=n=>(n+120)%12;
// Synthetic spectral peaks, with bass and upper harmonics, transposed into
// every chromatic key. No recordings or external music are needed.
function frame(root,intervals,{sampleRate=48000,fftSize=32768,silent=false,base=110}={}){
 const spectrum=new Float32Array(fftSize/2).fill(-110),samples=new Float32Array(fftSize).fill(silent?0:.03);
 if(!silent)for(const [i,n] of intervals.entries()){
   const hz=base*2**((root+n)/12);
   for(let h=1;h<=4;h++){
     const bin=hz*h*fftSize/sampleRate,peak=-20-i*2-(h-1)*12;
     for(let k=Math.floor(bin)-2;k<=Math.ceil(bin)+2;k++)spectrum[k]=Math.max(spectrum[k],peak-10*(k-bin)**2);
   }
 }
 return {samples,spectrum,sampleRate,fftSize};
}
test('Estimates all 24 transposed major/minor tonalities from polyphonic spectral frames',()=>{
 for(const sampleRate of [44100,48000])for(let root=0;root<12;root++)for(const quality of ['major','minor']){
   const minor=quality==='minor',third=minor?3:4,sixth=minor?8:9;
   // Tonic, predominant and dominant triads; tonic occurs most frequently.
   const session=detector.create();
   for(const [chord,count] of [[[0,third,7],20],[[5,sixth,12],8],[[7,11,14],8],[[0,third,7],20]]){
     const captured=frame(root,chord,{sampleRate});
     for(let i=0;i<count;i++)assert.equal(session.add(captured),true);
   }
   const result=session.estimate();
   assert.ok(result,`${root} ${quality}`);
   assert.equal(result.root,root,`${root} ${quality} @ ${sampleRate}`);
   assert.equal(result.quality,quality);
 }
});
test('Rejects silence, a single note, a uniform chroma and insufficient frames',()=>{
 const session=detector.create();
 for(let i=0;i<60;i++)assert.equal(session.add(frame(0,[0],{silent:true})),false);
 assert.equal(session.estimate(),null);
 for(let i=0;i<60;i++)session.add(frame(0,[0]));
 assert.equal(session.estimate(),null);
 assert.equal(detector.estimate(Array(12).fill(1)),null);
 const short=detector.create();short.add(frame(0,[0,4,7]));assert.equal(short.estimate(),null);
});
test('Relative major and minor retain the identical pentatonic pitch classes',()=>{
 const scale=({root,quality})=>(quality==='major'?[0,2,4,7,9]:[0,3,5,7,10]).map(n=>mod(n+root)).sort((a,b)=>a-b);
 for(let root=0;root<12;root++)for(const quality of ['major','minor']){
  const key={root,quality},relative=detector.relative(key);
  assert.deepEqual(scale(key),scale(relative));assert.deepEqual(detector.relative(relative),key);
 }
});
test('Returns a bounded reliability index and penalizes ambiguous or sparse evidence',()=>{
 const session=detector.create();
 const chordFrames=[[0,4,7],[5,9,12],[7,11,14]].map(chord=>frame(0,chord));
 const feed=(count)=>{for(let i=0;i<count;i++)session.add(chordFrames[i%3===0?1:i%3===1?2:0]);};
 feed(11);assert.equal(session.estimate(),null);
 feed(4);const early=session.estimate();
 assert.ok(early);
 feed(60);const later=session.estimate();
 assert.ok(later);
 for(const result of [early,later])assert.ok(Number.isInteger(result.reliability)&&result.reliability>=0&&result.reliability<=100);
 assert.ok(later.reliability>=early.reliability);
 const uncertain=detector.estimate([1,0,1,0,1,1,0,1,0,1,0,1]);
 assert.equal(uncertain.confidence,'uncertain');
 assert.ok(uncertain.reliability<=79);
});
test('Live estimates follow a modulation and keep a bounded recent audio window',()=>{
 const session=detector.create();
 function feed(root,count){
   const chords=[[0,4,7],[5,9,12],[7,11,14]].map(chord=>frame(root,chord));
   for(let i=0;i<count;i++)session.add(chords[i%10<6?0:i%10<8?1:2]);
 }
 feed(7,100);
 assert.equal(session.estimate().root,7);
 feed(0,150);
 const result=session.estimate();
 assert.equal(result.root,0);
 assert.equal(result.quality,'major');
 assert.equal(session.frames,120);
});


function progression(root,chords){
 const session=detector.create();
 for(const [intervals,count] of chords){
  const captured=frame(root,intervals);
  for(let i=0;i<count;i++)session.add(captured);
 }
 return session.estimate();
}

test('A prolonged dominant does not override its minor tonic after resolution',()=>{
 for(let root=0;root<12;root++)for(const dominant of [[7,11,14],[7,11,14,17]]){
  const result=progression(root,[[[0,3,7],10],[[5,8,12],8],[dominant,65],[[0,3,7],15]]);
  assert.ok(result,`root ${root}`);
  assert.equal(result.root,root,`root ${root} dominant ${dominant.length}`);
  assert.equal(result.quality,'minor');
 }
});

test('The ii–V–I cadence resolves to the tonic rather than the dominant',()=>{
 for(let root=0;root<12;root++){
  const result=progression(root,[[[2,5,9],20],[[7,11,14],20],[[0,4,7],20]]);
  assert.equal(result.root,root,`root ${root}`);
  assert.equal(result.quality,'major');
 }
});

test('A long isolated dominant seventh is ambiguous, not a high-reliability key',()=>{
 const result=progression(4,[[[7,11,14],50],[[7,11,14,17],50]]);
 assert.ok(result);
 assert.equal(result.confidence,'uncertain');
 assert.ok(result.reliability<=69);
});

test('Common modal and pop loops can retain their tonic without claiming certainty',()=>{
 const minor=progression(0,[[[0,3,7],20],[[8,12,15],20],[[3,7,10],20],[[10,14,17],20],[[0,3,7],10]]);
 assert.equal(minor.root,0);assert.equal(minor.quality,'minor');assert.ok(minor.reliability<=79);
 const major=progression(0,[[[0,4,7],20],[[7,11,14],20],[[9,12,16],20],[[5,9,12],20],[[0,4,7],10]]);
 assert.equal(major.root,0);assert.equal(major.quality,'major');assert.ok(major.reliability<=79);
});

test('Detects low E bass below the former 55 Hz floor',()=>{
 const captured=frame(7,[0],{base:27.5});
 const chroma=detector.chroma(captured);
 assert.ok(chroma);
 assert.ok(chroma.bass[7]>.5);
});

test('librosa filters share energy across semitone boundaries without losing detuned peaks',()=>{
 for(const cents of [-43,43]){
  const base=110*2**(cents/1200);
  const c=detector.chroma(frame(4,[0],{base}));
  assert.ok(c);
  const neighbour=mod(4+Math.sign(cents));
  assert.ok(c.notes[4]>c.notes[neighbour]&&c.notes[neighbour]>.12);
  for(let root=0;root<12;root++){
   const session=detector.create();
   for(const [intervals,count] of [[[0,3,7],10],[[5,8,12],8],[[7,11,14],25],[[0,3,7],15]]){
    const sample=frame(root,intervals,{base});
    for(let i=0;i<count;i++)session.add(sample);
   }
   const result=session.estimate();
   assert.equal(result?.root,root,`root ${root} at ${cents} cents`);
   assert.equal(result.quality,'minor');
  }
 }
});

test('Essentia resolves close candidates and disagreement suppresses high reliability',()=>{
 const session=detector.create();
 for(const [intervals,count] of [[[2,5,9],20],[[7,11,14],20],[[0,4,7],20]]){
  const sample=frame(0,intervals);
  for(let i=0;i<count;i++)session.add(sample);
 }
 assert.equal(session.estimate().confidence,'high');
 const conflict=session.estimate({root:7,quality:'major',strength:.8});
 assert.equal(conflict.confidence,'uncertain');
 assert.ok(conflict.reliability<=79);
 const notes=[1,0,1,0,1,1,0,1,0,1,0,1];
 assert.equal(detector.estimate(notes).root,0);
 assert.equal(detector.estimate(notes,notes,60,[],{root:9,quality:'minor',strength:.8}).root,9);
});
