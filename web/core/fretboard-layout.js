(() => {
  'use strict';
  function create({portrait,stringCount,maxFret,width,height,stageRatio=0}){
    const H=height??(portrait?1500:500);
    const W=width??(portrait?520:Math.max(1500,H*stageRatio));
    const fretStart=85,fretEnd=portrait?H-70:W-40,stringStart=portrait?85:88,stringEnd=portrait?W-55:H-48;
    const fretPos=f=>fretStart+(fretEnd-fretStart)*(f/maxFret);
    const stringPos=s=>stringStart+(stringEnd-stringStart)*(s/Math.max(1,stringCount-1));
    return {isP:portrait,W,H,fretStart,fretEnd,stringStart,stringEnd,fretPos,stringPos,maxFret};
  }
  const OPEN_CENTER=35;
  const fretCenter=(fret,fretPos)=>fret===0?OPEN_CENTER:(fretPos(fret-1)+fretPos(fret))/2;
  function fretWindow(start,end){
    return {maxFret:start===0?end:end-start+1,localFret:fret=>start===0?fret:fret-start+1};
  }
  window.FretboardLayout={create,fretCenter,fretWindow,OPEN_CENTER};
})();
