(() => {
  'use strict';
  const surfaces=new WeakMap();

  // Keep the entire phrase in view. Include the nut when the phrase fits in first position.
  function windowFor(columns){
    const frets=columns.flatMap(column=>column.notes.map(note=>note.fret));
    const last=Math.max(12,...frets);
    return [last<=12?0:Math.min(...frets,last-11),last];
  }
  function render(svg,exercise,engine,index,{renderCore,appearance,svgEl}){
    const {clientWidth:width,clientHeight:height}=svg.parentElement;
    if(!width||!height)return;
    const {columns,rootRecall}=exercise;
    const [start,end]=windowFor(exercise.rangeColumns||columns);
    const {maxFret,localFret}=FretboardLayout.fretWindow(start,end);
    const key=[start,end,width,height,engine.stringCount].join(':');
    let surface=surfaces.get(svg);
    if(surface?.key!==key){
      const core=renderCore(svg,{prefix:'routine',maxFret,fretOffset:start,fitPortrait:true});
      const layer=svgEl('g',{'data-neck-prefix':svg.dataset.neckPrefix,'data-note-radius':svg.dataset.noteRadius});
      svg.append(layer);
      surface={key,core,layer};surfaces.set(svg,surface);
    }
    const {core,layer}=surface;
    layer.replaceChildren();
    const points=new Map(),route=[],openBadges=new Set();
    for(const [i,column] of columns.entries()){
      // On the return journey only the starting note and confirmed notes are disclosed.
      if(rootRecall&&i>=index&&i!==0)break;
      for(const note of column.notes){
        const {string,fret}=note,id=string+':'+fret;
        const along=FretboardLayout.fretCenter(localFret(fret),core.fretPos),across=core.visualStringPos(string);
        const point=core.isP?{x:across,y:along}:{x:along,y:across};
        const state=i===index?'target':i<index?'played':'future';
        if(i<=index&&column.notes.length===1)route.push(point.x+','+point.y);
        if(!points.has(id)||state==='target'||(state==='played'&&points.get(id).state!=='target')){
          points.set(id,{...point,string,fret,state,label:column.noteName||MusicTheory.noteName(engine.noteAt(string,fret))});
        }
      }
    }
    if(route.length>1&&columns.every(column=>column.notes.length===1)){
      layer.append(svgEl('polyline',{points:route.join(' '),class:'routine-path'}));
    }
    for(const {string,fret,state,label,x,y} of points.values()){
      const attrs={'data-string':string,'data-fret':fret,'data-state':state};
      if(state==='future'){
        layer.append(svgEl('circle',{...attrs,cx:x,cy:y,r:8,fill:'#202939',stroke:'#85909e','stroke-width':1.8}));
      }else{
        appearance.note(layer,{x,y,isP:core.isP,label,target:true,
          color:state==='target'?FretboardAppearance.DEGREE_COLORS.third:'#969696',attrs});
        if(fret===0)openBadges.add(string);
      }
    }
    const chord=columns[index];
    if(chord?.muteMissing){
      for(let string=0;string<engine.stringCount;string++){
        if(chord.notes.some(note=>note.string===string))continue;
        const across=core.visualStringPos(string),along=FretboardLayout.OPEN_CENTER;
        layer.append(svgEl('text',{x:core.isP?across:along,y:core.isP?along:across,
          'text-anchor':'middle','dominant-baseline':'central','font-size':30,fill:'#b7c9df','data-muted-string':string},'×'));
        openBadges.add(string);
      }
    }
    for(const label of svg.querySelectorAll('.neck-tuning')){
      label.style.visibility=openBadges.has(Number(label.dataset.string))?'hidden':'';
    }
  }
  window.RoutineRenderer=Object.freeze({render});
})();
