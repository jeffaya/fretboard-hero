(() => {
  'use strict';
  // The exact synthesized PCM is also the reference used to identify speaker
  // echo. Only our generated sound is retained; microphone audio is never saved.
  function create(){
    let context=null,next=0,lastStroke=null;const sources=new Map(),buffers=new Map();let history=[];
    function outputTime(at){
      const stamp=context.getOutputTimestamp?.(),now=performance.now();
      // The timestamp describes an already rendered frame. Some WebKit audio
      // backends report a performanceTime that moves ahead by the context uptime.
      if(stamp?.performanceTime>0&&stamp.performanceTime<=now+10&&Number.isFinite(stamp.contextTime)){
        return stamp.performanceTime+(at-stamp.contextTime)*1000;
      }
      return now+(at-context.currentTime+(context.baseLatency||0)+(context.outputLatency||0))*1000;
    }
    function stop(){
      const now=context?outputTime(context.currentTime):performance.now();
      for(const [node,event] of sources){
        event.end=Math.min(event.end,now);try{node.stop()}catch{}
      }
      sources.clear();next=0;lastStroke=null;
    }
    function close(){stop();const old=context;context=null;buffers.clear();if(old&&old.state!=='closed')old.close().catch(()=>{})}
    function overlaps(event,start,end){return event.end>start&&event.start<end&&event.end>event.start}
    return {
      async open(){
        const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;
        let pending;
        try{
          if(!context)context=new Audio();
          pending=context;await pending.resume();return context===pending&&pending.state==='running';
        }catch{if(context===pending)close();return false}
      },
      schedule(pattern,snapshot,snapshotTime=performance.now()){
        if(!context||context.state!=='running')return;
        const step=snapshot.beatMs/pattern.division,renderTime=context.currentTime;
        // The next renderable sample reaches the speaker later than the frame.
        // Schedule ahead from that audible position on the visual beat grid.
        const audibleTime=outputTime(renderTime);
        const p=snapshot.position*pattern.division+(audibleTime-snapshotTime)/step;
        next=Math.max(next,Math.ceil(p-1e-7));
        while((next-p)*step<=150){
          const stroke=pattern.slots[next%pattern.slots.length];
          if(stroke&&next>=0){
            const delay=Math.max(0,(next-p)*step),at=renderTime+delay/1000;
            // On resume, the visual clock can advance before the audio device
            // renders again. Drop an overdue beat instead of stacking sources.
            const gap=lastStroke?Math.min(next-lastStroke.slot,pattern.division)*step:0;
            if(lastStroke&&(at-lastStroke.at)*1000<gap/2){next++;continue}
            lastStroke={slot:next,at};
            // Distinguish adjacent guide strokes when measuring the speaker-to-mic delay.
            const variant=next%4,key=`${stroke.mute}:${Boolean(stroke.accent)}:${variant}`;
            if(!buffers.has(key)){
              const pcm=RoutineEcho.render(stroke,context.sampleRate,variant),buffer=context.createBuffer(1,pcm.length,context.sampleRate);
              buffer.getChannelData(0).set(pcm);buffers.set(key,{buffer,pcm});
            }
            const source=context.createBufferSource(),{buffer,pcm}=buffers.get(key),start=audibleTime+delay;
            // AudioBufferSourceNode.start() may detach getChannelData() views.
            // Keep the synthesized PCM owned by the app for microphone comparison.
            const event={start,end:start+buffer.length/buffer.sampleRate*1000,rate:buffer.sampleRate,data:pcm};
            history.push(event);source.buffer=buffer;source.connect(context.destination);sources.set(source,event);
            source.onended=()=>{sources.delete(source);source.disconnect()};source.start(at);
          }
          next++;
        }
        history=history.filter(event=>event.end>performance.now()-2000);
      },
      recentStrokes(now){
        // Keep the emitted waveforms available across capture stalls. Multiple
        // occurrences of one cached waveform need only the longest audible one.
        const recent=new Map();
        for(const event of history){
          if(!overlaps(event,now-2000,now))continue;
          const previous=recent.get(event.data);
          if(!previous||event.end-event.start>previous.end-previous.start)recent.set(event.data,event);
        }
        return [...recent.values()];
      },
      reference(now){
        const rate=RoutineEcho.RATE,length=Math.round((RoutineEcho.WINDOW_MS+RoutineEcho.DELAY_MS)*rate/1000),start=now-length/rate*1000;
        const events=history.filter(event=>overlaps(event,start,now));
        if(!events.length)return null;
        const data=new Float64Array(length);
        for(const event of events){
          for(let i=Math.max(0,Math.floor((event.start-start)*rate/1000));i<length;i++){
            const time=start+i/rate*1000;if(time>=event.end)break;
            data[i]+=RoutineEcho.average(event.data,(time-event.start)*event.rate/1000,(time+1000/rate-event.start)*event.rate/1000);
          }
        }
        return data;
      },
      stop,close
    };
  }
  window.RoutineRhythmAudio=Object.freeze({create});
})();
