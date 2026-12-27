/* Polyphonic key estimation, independent of the microphone and the UI.
   Pitch classes use MusicTheory's A-based ordering (A = 0). */
(() => {
  'use strict';
  const major=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
  const minor=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  const mod=n=>(n%12+12)%12;
  const sum=a=>a.reduce((s,n)=>s+n,0);
  const MIN_FRAMES=12,WINDOW_FRAMES=120;
  const clamp=value=>Math.max(0,Math.min(1,value));
  function chroma({spectrum,samples,sampleRate,fftSize}){
    if(!spectrum?.length||!samples?.length||!sampleRate||!fftSize)return null;
    let energy=0;for(const sample of samples)energy+=sample*sample;
    const rms=Math.sqrt(energy/samples.length);
    if(!Number.isFinite(rms)||rms<.001)return null;
    const step=sampleRate/fftSize,lo=Math.max(2,Math.ceil(32.7/step)),hi=Math.min(spectrum.length-2,Math.floor(2200/step));
    let peak=-Infinity;
    for(let b=lo;b<=hi;b++)peak=Math.max(peak,spectrum[b]);
    if(peak < -85)return null;
    const bins=[];
    for(let b=lo;b<=hi;b++){
      const db=spectrum[b],left=spectrum[b-1],right=spectrum[b+1];
      if(!Number.isFinite(db)||db<Math.max(-90,peak-38)||db<=left||db<right)continue;
      // Sub-bin interpolation in dB improves low notes on mobile FFTs.
      const curvature=left-2*db+right;
      const offset=Number.isFinite(curvature)&&curvature!==0?Math.max(-.5,Math.min(.5,.5*(left-right)/curvature)):0;
      const hz=(b+offset)*step,midi=69+12*Math.log2(hz/440),pitch=Math.round(midi);
      if(Math.abs(midi-pitch)>.40)continue;
      bins.push({hz,pc:mod(pitch-69),db});
    }
    const notes=Array(12).fill(0),bass=Array(12).fill(0);
    for(const bin of bins){
      // Reduce upper harmonics whose fundamental is also present.
      const harmonic=bins.some(other=>other.hz<bin.hz*.6&&other.db>=bin.db-12&&[2,3,4,5].some(n=>Math.abs(bin.hz/(other.hz*n)-1)<.015));
      const weight=10**((bin.db-peak)/30)*(harmonic?.18:1);
      notes[bin.pc]+=weight;
      if(bin.hz<330)bass[bin.pc]+=weight/(1+bin.hz/330);
    }
    const total=sum(notes),bassTotal=sum(bass);
    if(!total)return null;
    return {notes:notes.map(v=>v/total),bass:bass.map(v=>bassTotal?v/bassTotal:0),rms};
  }
  function correlation(a,b){
    const ma=sum(a)/12,mb=sum(b)/12;
    let ab=0,aa=0,bb=0;
    for(let i=0;i<12;i++){const x=a[i]-ma,y=b[i]-mb;ab+=x*y;aa+=x*x;bb+=y*y}
    return aa&&bb?ab/Math.sqrt(aa*bb):0;
  }
  // Recognize a chord only when its constituent pitches are present and
  // its explanation is clearly better than the next chord. The sequence of
  // stable observations supplies harmonic direction, not just note counts.
  const shapes={major:[0,4,7],minor:[0,3,7],diminished:[0,3,6]};
  function observeChord({notes,bass}){
    const candidates=[];
    for(let root=0;root<12;root++)for(const [quality,shape] of Object.entries(shapes)){
      const [tonic,third,fifth]=shape.map(interval=>notes[mod(root+interval)]);
      if(Math.min(tonic,third,fifth)<.055)continue;
      const fit=tonic+third+fifth;
      if(fit<.58)continue;
      candidates.push({root,quality,score:fit+.24*bass[root]+.12*tonic});
    }
    candidates.sort((a,b)=>b.score-a.score);
    const [best,other]=candidates;
    return best&&(!other||best.score-other.score>=.035)?best:null;
  }
  function chordSequence(recent){
    const chords=[];
    let current=null,count=0;
    for(const frame of recent){
      const chord=frame.chord;
      if(!chord||!current||chord.root!==current.root||chord.quality!==current.quality){
        if(current&&count>=3){
          const last=chords.at(-1);
          if(!last||last.root!==current.root||last.quality!==current.quality)chords.push(current);
        }
        current=chord;count=0;
      }
      if(chord)count++;
    }
    if(current&&count>=3){
      const last=chords.at(-1);
      if(!last||last.root!==current.root||last.quality!==current.quality)chords.push(current);
    }
    return chords;
  }
  function cadenceEvidence(chords,root,quality){
    const degree=chord=>mod(chord.root-root);
    const tonic=chord=>degree(chord)===0&&chord.quality===quality;
    let authentic=0,modal=0,plagal=0,tonics=0;
    for(let i=0;i<chords.length;i++){
      const chord=chords[i];
      if(!tonic(chord))continue;
      tonics++;
      if(!i)continue;
      const previous=chords[i-1];
      if(degree(previous)===7&&previous.quality==='major'){
        authentic+=1;
        if(i>1){
          const before=chords[i-2];
          if(degree(before)===2||degree(before)===5)authentic+=.4;
        }
      }else if(quality==='minor'&&degree(previous)===10&&previous.quality==='major'){
        modal+=.65;
      }else if(degree(previous)===5&&previous.quality===quality){
        plagal+=.55;
      }
    }
    return {direction:Math.min(1,authentic*.85+modal*.45+plagal*.55),authentic,tonics};
  }
  function estimate(notes,bass=notes,frames=WINDOW_FRAMES,chords=[]){
    const total=sum(notes),bassTotal=sum(bass);
    if(!total||notes.filter(x=>x/total>.035).length<4)return null;
    const normalized=notes.map(x=>x/total),bassNorm=bass.map(x=>bassTotal?x/bassTotal:0);
    const candidates=[];
    for(let root=0;root<12;root++)for(const quality of ['major','minor']){
      const profile=quality==='major'?major:minor;
      const rotated=notes.map((_,i)=>profile[mod(i-root)]);
      const profileScore=correlation(normalized,rotated)+.26*bassNorm[root]+.08*bassNorm[mod(root+7)];
      const evidence=cadenceEvidence(chords,root,quality);
      const score=profileScore+.60*evidence.direction+.08*Math.min(1,evidence.tonics/Math.max(1,chords.length)*3);
      candidates.push({root,quality,score,profileScore,evidence});
    }
    candidates.sort((a,b)=>b.score-a.score);
    const [best,alternate]=candidates,margin=best.score-alternate.score;
    if(best.score<.36)return null;
    // A frequency match alone cannot establish the tonic. In particular a
    // long dominant chord must never earn high reliability by its duration.
    const hasDirection=chords.length>=3&&best.evidence.direction>=.55;
    const confirmed=hasDirection&&frames>=30&&best.profileScore>=.50&&margin>=.10&&(best.evidence.authentic>0||best.evidence.direction>=.85);
    const strength=clamp(best.profileScore),separation=clamp(margin/.20),coverage=clamp(frames/60);
    const direction=best.evidence.direction;
    const cap=confirmed?94:!hasDirection?69:79;
    const reliability=Math.min(cap,Math.round(100*(.35*strength+.25*separation+.20*coverage+.20*direction)));
    const confidence=confirmed&&reliability>=85?'high':'uncertain';
    return {root:best.root,quality:best.quality,score:best.score,
      alternate:{root:alternate.root,quality:alternate.quality,score:alternate.score},confidence,reliability};
  }
  function create(){
    const notes=Array(12).fill(0),bass=Array(12).fill(0);
    const recent=[];
    return {
      add(frame){
        const c=chroma(frame);if(!c)return false;
        recent.push({...c,chord:observeChord(c)});const expired=recent.length>WINDOW_FRAMES?recent.shift():null;
        for(let i=0;i<12;i++){notes[i]=Math.max(0,notes[i]+c.notes[i]-(expired?.notes[i]||0));bass[i]=Math.max(0,bass[i]+c.bass[i]-(expired?.bass[i]||0))}
        return true;
      },
      get frames(){return recent.length},
      estimate(){return recent.length>=MIN_FRAMES?estimate(notes,bass,recent.length,chordSequence(recent)):null}
    };
  }
  function relative({root,quality}){return {root:mod(root+(quality==='major'?9:3)),quality:quality==='major'?'minor':'major'}}
  const api={chroma,estimate,create,relative};
  if(typeof module!=='undefined')module.exports=api;
  else window.KeyDetector=Object.freeze(api);
})();

