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
    const step=sampleRate/fftSize,lo=Math.max(2,Math.ceil(55/step)),hi=Math.min(spectrum.length-2,Math.floor(2200/step));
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
  function estimate(notes,bass=notes,frames=WINDOW_FRAMES){
    const total=sum(notes),bassTotal=sum(bass);
    if(!total||notes.filter(x=>x/total>.035).length<4)return null;
    const normalized=notes.map(x=>x/total),bassNorm=bass.map(x=>bassTotal?x/bassTotal:0);
    const candidates=[];
    for(let root=0;root<12;root++)for(const quality of ['major','minor']){
      const profile=quality==='major'?major:minor;
      const rotated=notes.map((_,i)=>profile[mod(i-root)]);
      const score=correlation(normalized,rotated)+.26*bassNorm[root]+.08*bassNorm[mod(root+7)];
      candidates.push({root,quality,score});
    }
    candidates.sort((a,b)=>b.score-a.score);
    const [best,alternate]=candidates,margin=best.score-alternate.score;
    if(best.score<.36)return null;
    const confidence=best.score>=.72&&margin>=.08?'high':'uncertain';
    // Heuristic evidence index (not a calibrated probability). Penalize
    // ambiguity between keys and sparse audio even when correlation is high.
    const strength=clamp(best.score),separation=clamp(margin/.16),coverage=clamp(frames/60);
    const reliability=Math.min(confidence==='high'?100:79,Math.round(100*(.50*strength+.30*separation+.20*coverage)));
    return {...best,alternate,confidence,reliability};
  }
  function create(){
    const notes=Array(12).fill(0),bass=Array(12).fill(0);
    const recent=[];
    return {
      add(frame){
        const c=chroma(frame);if(!c)return false;
        recent.push(c);const expired=recent.length>WINDOW_FRAMES?recent.shift():null;
        for(let i=0;i<12;i++){notes[i]=Math.max(0,notes[i]+c.notes[i]-(expired?.notes[i]||0));bass[i]=Math.max(0,bass[i]+c.bass[i]-(expired?.bass[i]||0))}
        return true;
      },
      get frames(){return recent.length},
      estimate(){return recent.length>=MIN_FRAMES?estimate(notes,bass,recent.length):null}
    };
  }
  function relative({root,quality}){return {root:mod(root+(quality==='major'?9:3)),quality:quality==='major'?'minor':'major'}}
  const api={chroma,estimate,create,relative};
  if(typeof module!=='undefined')module.exports=api;
  else window.KeyDetector=Object.freeze(api);
})();
