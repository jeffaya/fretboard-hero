/* YIN difference / cumulative mean normalization, with sub-sample interpolation. */
(function(root){
  'use strict';
  // Reject near-silence, not soft fingerpicking. YIN's normalized difference
  // still requires a periodic signal; lowering this floor does not relax it.
  const minLevel=0.0005;
  function detect(samples, sampleRate, {maxFrequency=1000,ringingTargetMidi}={}){
    // Decimate to ~12 kHz: enough resolution for open strings, low CPU on phones.
    const step=Math.max(1,Math.floor(sampleRate/12000)), rate=sampleRate/step;
    const size=Math.floor(samples.length/step), x=new Float32Array(size);
    let energy=0,mean=0;
    for(let i=0;i<size;i++){let sum=0;for(let j=0;j<step;j++)sum+=samples[i*step+j];x[i]=sum/step;mean+=x[i];}
    mean/=size;
    for(let i=0;i<size;i++){x[i]-=mean;energy+=x[i]*x[i];}
    if(Math.sqrt(energy/size)<minLevel)return null;
    const max=Math.min(Math.floor(rate/32),Math.floor(size/2)-1), min=Math.floor(rate/maxFrequency), span=size-max;
    const d=new Float32Array(max+1);let total=0;
    for(let lag=1;lag<=max;lag++){
      let sum=0;for(let i=0;i<span;i++){const delta=x[i]-x[i+lag];sum+=delta*delta;}
      total+=sum;d[lag]=total?sum*lag/total:1;
    }
    // A quieter liaison can still be periodic under a ringing string. Only its
    // requested pitch may use the weaker valley; strong harmonics still need
    // the original threshold to displace the fundamental.
    const threshold=ringingTargetMidi===undefined ? 0.12 : 0.24;
    for(let lag=Math.max(2,min);lag<max;lag++){
      if(d[lag]>=threshold)continue;
      while(lag+1<max&&d[lag+1]<d[lag])lag++;
      const a=d[lag-1],b=d[lag],c=d[lag+1],den=a-2*b+c;
      const offset=den?(a-c)/(2*den):0;
      const hz=rate/(lag+Math.max(-1,Math.min(1,offset)));
      if(d[lag]<0.12||Math.abs(cents(hz,ringingTargetMidi))<=45)return hz;
    }
    return null;
  }
  // The tuner measures the harmonic series of a single plucked string. The
  // strongest spectral peak is often an overtone, especially on phone microphones.
  function detectTuner(samples,sampleRate,spectrum){
    if(!detect(samples.subarray(-Math.ceil(sampleRate*.12)),sampleRate,{maxFrequency:1600}))return null;
    const binHz=sampleRate/(2*spectrum.length);
    const limit=Math.min(spectrum.length-1,Math.ceil(5000/binHz));
    const peaks=[];
    let loudest=null;
    for(let bin=Math.max(2,Math.floor(28/binHz));bin<limit;bin++){
      const left=spectrum[bin-1],center=spectrum[bin],right=spectrum[bin+1];
      if(!Number.isFinite(center)||center<=left||center<right)continue;
      // Sub-bin interpolation of the Blackman-windowed log magnitude.
      const offset=(left-right)/(2*(left-2*center+right));
      const peak={hz:(bin+(Number.isFinite(offset)?offset:0))*binHz,db:center};
      peaks.push(peak);
      if(!loudest||center>loudest.db)loudest=peak;
    }
    if(!loudest)return null;
    const audible=peaks.filter(peak=>peak.db>=loudest.db-36);
    let bestSupport=-1,estimate=null;
    for(let harmonic=1;harmonic<=8;harmonic++){
      const candidate=loudest.hz/harmonic;
      if(candidate<28)break;
      let support=0;
      const lowPartials=[];
      for(const peak of audible){
        const multiple=Math.round(peak.hz/candidate);
        if(multiple<1||multiple>12)continue;
        const expected=multiple*candidate;
        if(Math.abs(peak.hz-expected)>Math.max(.1*binHz,expected*.005))continue;
        support+=10**((peak.db-loudest.db)/20);
        if(lowPartials.length<3)lowPartials.push(peak.hz/multiple);
      }
      // A subharmonic must explain additional audible peaks. A pure high E
      // also fits all its subharmonics, so ties retain the original octave.
      if(support<=bestSupport+.022)continue;
      bestSupport=support;
      // Favor low partials on stiff strings. The median rejects one peak
      // displaced by room noise near the fundamental of a bass string.
      estimate=lowPartials.length===3?lowPartials.sort((a,b)=>a-b)[1]:lowPartials[0];
    }
    return estimate;
  }
  const frequency=midi=>440*Math.pow(2,(midi-69)/12);
  const cents=(hz,midi)=>1200*Math.log2(hz/frequency(midi));
  const closest=(hz,courses)=>courses.reduce((best,c,i)=>Math.abs(cents(hz,c.midi))<Math.abs(cents(hz,courses[best].midi))?i:best,0);
  const api={detect,detectTuner,frequency,cents,closest,minLevel};
  if(typeof module==='object')module.exports=api;else root.FretboardPitch=api;
})(typeof window==='object'?window:globalThis);
