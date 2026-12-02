/* Match only the application's known playback waveform, never a timing window. */
(function(root){
  'use strict';
  const RATE=4000,WINDOW_MS=90,DELAY_MS=450;
  const MAX_RESIDUAL_POWER=.002;
  function render(stroke,rate,variant=0){
    const duration=stroke.mute==='percussive'?.035:stroke.mute==='palm'?.065:.13;
    const frequency=stroke.mute==='percussive'?1600:stroke.mute==='palm'?450:850;
    const omega=2*Math.PI*frequency/rate,alpha=Math.sin(omega)/(2*.7),a0=1+alpha;
    const b0=alpha/a0,b2=-b0,a1=-2*Math.cos(omega)/a0,a2=(1-alpha)/a0;
    const data=new Float32Array(Math.ceil(rate*(duration+.01))),volume=stroke.accent?.65:.4;
    // Band-limit the reference before speaker playback so downsampling does
    // not turn fractional device latency into an unrelated aliased waveform.
    let power=0;let seed=17+variant*997,x1=0,x2=0,y1=0,y2=0;const low=new Float64Array(4),cut=1-Math.exp(-2*Math.PI*900/rate);
    for(let i=0;i<data.length;i++){
      seed=seed*16807%2147483647;const x=seed/2147483647*2-1,t=i/rate;
      const y=b0*x+b2*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;
      const gain=t<.003?.0001+(volume-.0001)*t/.003:t<duration?volume*Math.pow(.0001/volume,(t-.003)/(duration-.003)):.0001;
      power+=(y*gain)**2;let value=y*gain;for(let pole=0;pole<low.length;pole++){low[pole]+=cut*(value-low[pole]);value=low[pole]}data[i]=value;
    }
    // Preserve the original preview loudness and accent ratio.
    const loudness=Math.sqrt(power/(data.reduce((sum,x)=>sum+x*x,0)||1));
    for(let i=0;i<data.length;i++)data[i]*=loudness;
    return data;
  }
  // Fractional integration avoids phase-dependent aliasing at 44.1 kHz.
  function average(data,a,b){
    let sum=0;
    for(let i=Math.max(0,Math.floor(a));i<Math.min(data.length,Math.ceil(b));i++)sum+=data[i]*(Math.min(b,i+1)-Math.max(a,i));
    return sum/Math.max(1e-9,b-a);
  }
  function reduce(samples,rate,length=Math.round(WINDOW_MS*RATE/1000),start=samples.length-WINDOW_MS*rate/1000){
    const out=new Float64Array(length);
    let mean=0;
    for(let i=0;i<length;i++){
      out[i]=average(samples,start+i*rate/RATE,start+(i+1)*rate/RATE);mean+=out[i];
    }
    mean/=length||1;for(let i=0;i<length;i++)out[i]-=mean;return out;
  }
  const energy=data=>data.reduce((sum,x)=>sum+x*x,0);
  const difference=data=>data.map((value,i)=>i?value-data[i-1]:0);
  function strongest(input,reference,lead,checkDelay){
    let best={score:0,lag:0};const power=energy(input);
    if(power<1e-12)return best;
    const scores=checkDelay?new Float32Array(lead+1):null;
    for(let lag=0;lag<=lead;lag++){
      let dot=0,refPower=0,mean=0;
      for(let i=0;i<input.length;i++){const x=reference[lead+i-lag]||0;dot+=input[i]*x;refPower+=x*x;mean+=x}
      refPower-=mean*mean/input.length;const score=refPower>1e-10?dot*dot/(power*refPower):0;
      if(scores)scores[lag]=score;
      if(score>best.score)best={score,lag};
    }
    // Similar matches at another stroke make the acoustic delay ambiguous.
    if(scores&&best.score>=.5&&!scores.some((score,lag)=>Math.abs(lag-best.lag)>RATE*.012&&score>=best.score*.9))
      best.delayMs=best.lag*1000/RATE;
    return best;
  }
  function project(input,reference,lead,lags){
    const columns=lags.map(lag=>Float64Array.from(input,(_,i)=>reference[lead+i-lag]||0)),n=columns.length;
    for(const column of columns){const mean=column.reduce((sum,x)=>sum+x,0)/column.length;for(let i=0;i<column.length;i++)column[i]-=mean}
    const matrix=Array.from({length:n},()=>new Float64Array(n+1));let trace=0;
    for(let i=0;i<n;i++){
      for(let j=i;j<n;j++){let value=0;for(let k=0;k<input.length;k++)value+=columns[i][k]*columns[j][k];matrix[i][j]=matrix[j][i]=value}
      for(let k=0;k<input.length;k++)matrix[i][n]+=columns[i][k]*input[k];trace+=matrix[i][i];
    }
    // Ridge regularization prevents narrow-band playback from fitting arbitrary
    // microphone noise with huge, mutually cancelling filter coefficients.
    for(let i=0;i<n;i++)matrix[i][i]+=Math.max(1e-10,trace/n*1e-4);
    for(let i=0;i<n;i++){
      let pivot=i;for(let j=i+1;j<n;j++)if(Math.abs(matrix[j][i])>Math.abs(matrix[pivot][i]))pivot=j;
      [matrix[i],matrix[pivot]]=[matrix[pivot],matrix[i]];
      const divisor=matrix[i][i];if(Math.abs(divisor)<1e-14)continue;
      for(let k=i;k<=n;k++)matrix[i][k]/=divisor;
      for(let j=i+1;j<n;j++){const factor=matrix[j][i];for(let k=i;k<=n;k++)matrix[j][k]-=factor*matrix[i][k]}
    }
    const coefficients=new Float64Array(n);
    for(let i=n-1;i>=0;i--){coefficients[i]=matrix[i][n];for(let j=i+1;j<n;j++)coefficients[i]-=matrix[i][j]*coefficients[j]}
    return Float64Array.from(input,(value,k)=>value-columns.reduce((sum,column,i)=>sum+column[k]*coefficients[i],0));
  }
  function dropRepeatedQuanta(packet){
    // A stalled device can replay the last 128-sample Web Audio render block.
    const quantum=128;
    let copy=null,last=0,write=0,i=quantum;
    while(i<packet.length){
      if(packet[i]!==packet[i-quantum]){i++;continue}
      const start=i;
      while(i<packet.length&&packet[i]===packet[i-quantum])i++;
      const run=i-start,whole=Math.round(run/quantum)*quantum;
      // The window can end inside a duplicate. At an interior boundary a
      // resampler can alter the few samples on either side of the block.
      let count=whole;
      if(i===packet.length&&run>=32)count=run;
      else if(whole<quantum||Math.abs(whole-run)>8)continue;
      if(!copy)copy=packet.slice();
      const until=i-count;
      copy.set(packet.subarray(last,until),write);write+=until-last;last=i;
    }
    if(!copy)return packet;
    copy.set(packet.subarray(last),write);
    return copy.subarray(0,write+packet.length-last);
  }
  // Keep the non-silent packets in order. A device may pause the stream for
  // a packet, then resume at the next sample of the same physical attack.
  function capturePackets(samples,rate){
    const window=samples.subarray(-Math.ceil(rate*WINDOW_MS/1000)),packets=[];
    let start=0,i=0;
    while(i<window.length){
      if(window[i]!==0){i++;continue}
      const gap=i;
      while(i<window.length&&window[i]===0)i++;
      if(i-gap>=Math.ceil(rate*.00025)){
        if(gap>start)packets.push(window.subarray(start,gap));
        start=i;
      }
    }
    if(start<window.length)packets.push(window.subarray(start));
    return packets.map(dropRepeatedQuanta);
  }
  function attackStart(samples){
    let peak=0;for(const value of samples)peak=Math.max(peak,Math.abs(value));
    return samples.findIndex(value=>Math.abs(value)>peak*.02);
  }
  function matchesRecentStroke(samples,rate,strokes){
    if(!strokes.length)return false;
    const packets=capturePackets(samples,rate);
    if(!packets.length)return false;
    const pieces=packets.map(packet=>{
      const size=Math.floor(packet.length*RATE/rate);
      const input=reduce(packet,rate,size,0);
      return {input,power:energy(input),samples:packet.length};
    });
    const totalPower=pieces.reduce((sum,piece)=>sum+piece.power,0);
    // Short, isolated fragments cannot establish the identity of a click.
    if(!pieces.some(p=>p.input.length>=RATE*.010&&p.power>totalPower*.1))return false;
    for(const stroke of strokes){
      const size=Math.min(stroke.data.length,Math.round((stroke.end-stroke.start)*stroke.rate/1000));
      const data=stroke.data.subarray(0,size),ratio=stroke.rate/rate;
      let position=attackStart(data)-attackStart(packets[0])*ratio;
      let unexplained=0;
      for(const piece of pieces){
        if(piece.input.length>=4&&piece.power>1e-10){
          // Reuse the room-echo fit with a narrow search around the observed
          // onset. Each packet can have a different fractional sample delay.
          const margin=32;
          const ref=Float64Array.from({length:piece.input.length+2*margin},(_,i)=>
            average(data,position+(i-margin)*stroke.rate/RATE,position+(i-margin+1)*stroke.rate/RATE));
          unexplained+=analyzeReference(piece.input,piece.power,ref,true).residualPower;
        }else unexplained+=piece.power;
        if(unexplained>=totalPower*MAX_RESIDUAL_POWER)break;
        position+=piece.samples*ratio;
      }
      if(unexplained<totalPower*MAX_RESIDUAL_POWER)return true;
    }
    return false;
  }
  function analyzeReference(input,power,reference,packet=false){
    const result={guideOnly:false,delayMs:null,residualPower:power};
    if(!reference)return result;
    const lead=reference.length-input.length;
    if(lead<0)return result;
    let residual=input;const lags=[];
    // Fit the direct sound plus up to two distinct room reflections. A real
    // guitar is not correlated with the seeded guide noise, even on the beat.
    for(let path=0;path<3;path++){
      const match=strongest(residual,reference,lead,!packet&&path===0);
      if(path===0&&match.delayMs!==undefined)result.delayMs=match.delayMs;
      if(match.score<(path?.25:.12))break;
      if(!packet&&path===0&&result.delayMs===null){
        // A loud chord can mask the guide in the low frequencies. Verify the
        // same lag independently using the higher frequencies of the click.
        const click=strongest(difference(input),difference(reference),lead,true);
        if(click.delayMs!==undefined&&Math.abs(click.lag-match.lag)<=RATE*.002)result.delayMs=click.delayMs;
      }
      const width=packet?Math.min(8,Math.floor(input.length/12)):8;
      for(let offset=-width;offset<=width+(packet?0:4);offset++){const lag=match.lag+offset;if(lag>=0&&lag<=lead&&!lags.includes(lag))lags.push(lag)}
      residual=project(input,reference,lead,lags);
      result.residualPower=energy(residual);
      if(result.residualPower/power<MAX_RESIDUAL_POWER){result.guideOnly=true;break}
    }
    return result;
  }
  function analyze(samples,sampleRate,reference,strokes=[]){
    const input=reduce(samples,sampleRate),power=energy(input);
    if(power<1e-10)return {silent:true,guideOnly:false,delayMs:null};
    const result=analyzeReference(input,power,reference);
    if(!result.guideOnly&&matchesRecentStroke(samples,sampleRate,strokes)){
      // Preserve only a delay measured from the actual playback timestamps.
      result.guideOnly=true;
    }
    return {guideOnly:result.guideOnly,delayMs:result.delayMs};
  }
  const api={RATE,WINDOW_MS,DELAY_MS,render,average,analyze};
  if(typeof module==='object')module.exports=api;else root.RoutineEcho=Object.freeze(api);
})(typeof window==='object'?window:globalThis);
