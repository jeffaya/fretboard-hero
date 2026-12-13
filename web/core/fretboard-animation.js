(() => {
  'use strict';
  const DURATION=480,EASING='cubic-bezier(.22,.75,.22,1)';
  const contexts=new WeakMap();
  const mod=n=>((n%12)+12)%12;
  const signedDelta=(from,to)=>{
    if(!Number.isFinite(from)||!Number.isFinite(to))return 0;
    const d=mod(to-from);return d>6?d-12:d;
  };

  function transitionPlan(previous,next){
    return {
      delta:signedDelta(previous.pitch,next.pitch),
      rigid:next.mode==='pentatonic'||next.mode==='fretmap',
      crossStrings:previous.selection!==next.selection&&['triads','caged','chords'].includes(next.mode)
    };
  }

  // Match musical occurrences, not DOM order. Octave repetitions are distinct
  // occurrences; never jump a note across the neck to match a wrapped octave.
  function matchItems(before,after,{delta=0,rigid=false,crossStrings=false}={}){
    const candidates=[];
    for(const [i,a] of before.entries())for(const [j,b] of after.entries()){
      if(a.kind!==b.kind)continue;
      const sameString=a.string===b.string,distance=Math.abs(b.fret-a.fret-delta);
      const note=a.kind==='note',sameRole=a.role===b.role;
      if(!note&&!sameRole)continue;
      if(sameString&&distance===0&&(rigid||sameRole||delta===0&&note)){
        candidates.push({i,j,score:0});continue;
      }
      if(!note){
        // A position bracket can be shortened by clipping at either end.
        if(sameString&&distance<=5)candidates.push({i,j,score:1+distance});
        continue;
      }
      if(rigid||!sameRole||(!sameString&&!crossStrings))continue;
      if(distance>(sameString?(delta?2:6):7))continue;
      candidates.push({i,j,score:1+distance+Math.abs(a.string-b.string)*2});
    }
    candidates.sort((a,b)=>a.score-b.score||a.i-b.i||a.j-b.j);
    const usedBefore=new Set(),usedAfter=new Set(),matches=[];
    for(const {i,j} of candidates){
      if(usedBefore.has(i)||usedAfter.has(j))continue;
      usedBefore.add(i);usedAfter.add(j);matches.push([i,j]);
    }
    return matches;
  }

  const selector='.neck-note,[data-motion-kind]';
  const center=box=>({x:box.x+box.width/2,y:box.y+box.height/2});
  const translate=(x,y)=>'translate('+x+'px,'+y+'px)';
  function descriptor(node){
    const d=node.dataset,kind=d.motionKind||'note';
    return {kind,role:d.motionRole||d.degree||d.note||'',string:Number(d.string??-1),fret:Number(d.motionFret??d.fret)};
  }
  function cloneVisual(node,kind){
    const clone=node.cloneNode(true),originals=[node,...node.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
    for(const [i,copy] of copies.entries()){
      // Guide styling normally comes from CSS classes. Inline the presentation
      // before removing semantic classes/attributes from the departing copy.
      if(kind==='guide'){
        const style=getComputedStyle(originals[i]);
        for(const name of ['fill','stroke','stroke-width','stroke-dasharray','stroke-linecap','vector-effect','font-weight','text-anchor','dominant-baseline'])
          copy.style.setProperty(name,style.getPropertyValue(name));
      }
      for(const attr of [...copy.attributes]){
        if(attr.name==='class'||attr.name==='id'||attr.name.startsWith('data-'))copy.removeAttribute(attr.name);
      }
    }
    clone.setAttribute('aria-hidden','true');
    return clone;
  }
  function snapshot(svg,{copy=false}={}){
    const items=[];
    for(const node of svg.querySelectorAll(selector)){
      const rect=node.getBoundingClientRect(),data=descriptor(node);
      if(!Number.isFinite(data.fret)||(!rect.width&&!rect.height))continue;
      const box=node.getBBox();
      items.push({...data,node,local:center(box),screen:center(rect),
        opacity:copy?Number(getComputedStyle(node).opacity):1,
        clone:copy?cloneVisual(node,data.kind):null});
    }
    return items;
  }
  function userPoint(svg,matrix,screen){
    const point=svg.createSVGPoint();point.x=screen.x;point.y=screen.y;
    return point.matrixTransform(matrix);
  }
  function fretShift(svg,delta){
    const labels=[...svg.querySelectorAll('[data-fret-label]')];
    if(labels.length<3)return {x:0,y:0};
    const a=labels.at(-2),b=labels.at(-1);
    return {x:delta*(Number(b.getAttribute('x'))-Number(a.getAttribute('x'))),
      y:delta*(Number(b.getAttribute('y'))-Number(a.getAttribute('y')))};
  }
  function animate(node,from,to,opacityFrom,opacityTo){
    if(typeof node.animate!=='function')return null;
    return node.animate([
      {transform:translate(from.x,from.y),opacity:opacityFrom},
      {transform:translate(to.x,to.y),opacity:opacityTo}
    ],{duration:DURATION,easing:EASING});
  }
  function play(svg,before,after,plan){
    const matrix=svg.getScreenCTM()?.inverse();if(!matrix)return;
    const matches=matchItems(before,after,plan),matchedBefore=new Set(),matchedAfter=new Set();
    const shift=fretShift(svg,plan.delta),zero={x:0,y:0};
    for(const [i,j] of matches){
      const a=before[i],b=after[j],start=userPoint(svg,matrix,a.screen);
      const offset={x:start.x-b.local.x,y:start.y-b.local.y};
      matchedBefore.add(i);matchedAfter.add(j);
      if(Math.hypot(offset.x,offset.y)>.5||a.opacity<.99)
        animate(b.node,offset,zero,a.opacity,1);
    }
    for(const [j,b] of after.entries()){
      if(!matchedAfter.has(j))animate(b.node,{x:-shift.x,y:-shift.y},zero,0,1);
    }
    // Departing visuals are non-interactive and have no note/guide identity.
    // The final SVG always contains only the newly calculated musical notes.
    const leaving=before.filter((_,i)=>!matchedBefore.has(i));
    if(!leaving.length)return;
    const layer=document.createElementNS('http://www.w3.org/2000/svg','g');
    layer.setAttribute('aria-hidden','true');layer.setAttribute('data-no-i18n','');
    layer.setAttribute('pointer-events','none');layer.setAttribute('data-fretboard-motion-exit','');
    svg.insertBefore(layer,svg.querySelector('.neck-note')||null);
    const cleanup=node=>{node.remove();if(!layer.childNodes.length)layer.remove()};
    for(const a of leaving){
      const node=a.clone,start=userPoint(svg,matrix,a.screen);
      const offset={x:start.x-a.local.x,y:start.y-a.local.y};
      layer.append(node);
      const animation=animate(node,offset,{x:offset.x+shift.x,y:offset.y+shift.y},a.opacity,0);
      if(animation){animation.onfinish=()=>cleanup(node);animation.oncancel=()=>cleanup(node)}
      else cleanup(node);
    }
  }

  // Capture before the existing renderer rebuilds its SVG. The musical engine
  // remains the sole source of truth; no delays, alternative note calculations,
  // or animation state ever enter the app's controls.
  function transition(svg,next,requested,render){
    const previous=contexts.get(svg);contexts.set(svg,{...next});
    const enabled=requested&&previous?.mode===next.mode&&JSON.stringify(previous)!==JSON.stringify(next)
      &&typeof svg.getScreenCTM==='function'&&typeof svg.animate==='function'
      &&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let before=[];
    if(enabled){try{before=snapshot(svg,{copy:true})}catch{/* Hidden or detached SVG: render directly. */}}
    render();
    if(before.length){try{play(svg,before,snapshot(svg),transitionPlan(previous,next))}catch{/* Motion is optional; the final notes are already rendered. */}}
  }

  window.FretboardAnimation={transition,transitionPlan,matchItems,signedDelta,DURATION};
})();
