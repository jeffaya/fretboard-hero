const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={window:{}};
vm.runInNewContext(fs.readFileSync('web/core/fretboard-animation.js','utf8'),context);
const {signedDelta,matchItems,transitionPlan,DURATION}=context.window.FretboardAnimation;
const plain=v=>JSON.parse(JSON.stringify(v));
const note=(string,fret,role='root')=>({kind:'note',string,fret,role});
const guide=(fret,role='1')=>({kind:'guide',string:-1,fret,role});
const segment=(string,fret,role='1')=>({kind:'segment',string,fret,role});

test('Transposition takes the nearest chromatic direction across the octave boundary',()=>{
  assert.equal(signedDelta(11,0),1);
  assert.equal(signedDelta(0,11),-1);
  assert.equal(signedDelta(0,2),2);
  assert.equal(signedDelta(null,2),0);
  assert.equal(DURATION,480);
});
test('Penta transposes matching notes, bands and position brackets without wrapping across the neck',()=>{
  const before=[note(0,5),note(0,0,'third'),note(0,12,'third'),segment(0,5),guide(5)];
  const after=[note(0,7),note(0,2,'third'),note(0,14,'third'),segment(0,7),guide(7)];
  assert.deepEqual(plain(matchItems(before,after,{delta:2,rigid:true})),[[0,0],[1,1],[2,2],[3,3],[4,4]]);
  assert.deepEqual(plain(matchItems([note(0,11)],[note(0,0)],{delta:1,rigid:true})),[]);
});
test('Relative major/minor retains the same physical penta notes despite new degrees',()=>{
  const plan=transitionPlan({mode:'pentatonic',pitch:5,quality:'minor'},{mode:'pentatonic',pitch:5,quality:'major'});
  assert.deepEqual(plain(matchItems([note(0,5,'root')],[note(0,5,'sixth')],plan)),[[0,0]]);
});
test('Filtering the Map keeps shared notes and does not invent a transposition',()=>{
  const plan=transitionPlan({mode:'fretmap',pitch:null,selection:'all'},{mode:'fretmap',pitch:0,selection:'A'});
  assert.equal(plan.delta,0);
  assert.deepEqual(plain(matchItems([note(1,0,'A'),note(1,1,'A#')],[note(1,0,'A')],plan)),[[0,0]]);
});
test('A triad change preserves common tones first, then matches remaining degrees across strings',()=>{
  const plan=transitionPlan({mode:'triads',pitch:0,selection:'GBE'},{mode:'triads',pitch:0,selection:'DGB'});
  assert.equal(plan.crossStrings,true);
  const pairs=matchItems([note(3,2,'root'),note(4,1,'third'),note(5,0,'fifth')],[note(3,2,'root'),note(2,7,'third'),note(4,5,'fifth')],plan);
  assert.deepEqual(plain(pairs),[[0,0],[2,2],[1,1]]);
  assert.equal(new Set(pairs.map(p=>p[1])).size,pairs.length);
});
test('Chord quality moves only changed degrees and does not match unrelated notes',()=>{
  assert.deepEqual(plain(matchItems([note(2,7),note(3,6,'third')],[note(2,7),note(3,5,'third')],{delta:0})),[[0,0],[1,1]]);
  assert.deepEqual(plain(matchItems([note(2,7,'root')],[note(2,8,'fifth')],{delta:0})),[]);
});
