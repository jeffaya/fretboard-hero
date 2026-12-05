(function(root){
  'use strict';
  // Consecutive evidence, not accumulated successes: a wrong note resets the hold.
  // Identical pitches in adjacent positions need a release or a fresh attack.
  function createGate(){
    let since=null,last=-Infinity,blocked=false,quietSince=null,previousLevel=0,attack=0,confirmations=0;
    return {
      reset(repeat=false){since=null;last=-Infinity;blocked=repeat;quietSince=null;previousLevel=0;attack=0;confirmations=0},
      update({match,level,now,chord=false,holdMs=chord?160:190,minConfirmations=chord?3:2,maxGapMs=250}){
        if(now-last>maxGapMs){since=null;confirmations=0}last=now;
        // A fresh pluck is a relative rise, even when both notes are quiet.
        const onset=match&&previousLevel>0&&level>previousLevel*1.9;
        previousLevel=level;
        if(blocked){
          if(!match){if(quietSince===null)quietSince=now;if(now-quietSince>=150)blocked=false}else quietSince=null;
          if(onset)attack=now;
          if(attack&&now-attack>=180)blocked=false;
          if(blocked)return false;
        }
        if(!match){since=null;confirmations=0;return false}
        if(since===null)since=now;
        confirmations++;
        // Both elapsed time and consecutive observations are required, even
        // when a fluent exercise uses a shorter hold and a faster cadence.
        if(now-since<holdMs||confirmations<minConfirmations)return false;
        since=null;confirmations=0;blocked=true;quietSince=null;attack=0;return true;
      }
    };
  }
  const api={createGate};
  if(typeof module==='object')module.exports=api;else root.RoutineGuide=Object.freeze(api);
})(typeof window==='object'?window:globalThis);

