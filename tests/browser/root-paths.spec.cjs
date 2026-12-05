const {test,expect,configure,ready,openMenu,drawer,choose}=require('./fixtures.cjs');
async function start(page,{instrument='guitar',locale='fr',unlocked=false}={}){
  await page.addInitScript(()=>localStorage.setItem('fretboard-routine-microphone','off'));
  await configure(page,{unlocked});await page.goto(`/?instrument=${instrument}&lang=${locale}`);await ready(page);
  await page.clock.install();await openMenu(page,'routine');
}
async function next(page){await page.locator('#routineNext').click();await page.clock.runFor(2800)}
const board=page=>page.locator('#routineBoard');
async function positions(page){
  return board(page).locator('[data-state]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.fret)).sort((a,b)=>a-b).map(String));
}
const routineLayouts=[
  [1920,1080,false],[1920,900,false],[1440,900,false],[1366,768,false],[1024,768,false],
  [820,1180,false],[768,1024,false],[932,430,true],[393,852,true]
];
for(const [width,height,compact] of routineLayouts){
  test(`Routine uses the Map toolbar and full-width neck at ${width}×${height}`,async({page,hasTouch})=>{
    await page.setViewportSize({width,height});
    // These assertions measure layout; the halo's animated and reduced-motion states have their own test.
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.addInitScript(()=>localStorage.setItem('fretboard-routine-microphone','off'));
    await page.goto('/?instrument=guitar&lang=fr');await ready(page);
    await openMenu(page,'fretmap');
    const map=page.locator('#mapFretboard'),mapWidth=(await map.locator('[data-neck-texture]').boundingBox()).width;
    await expect(page.locator('#mapMenuBtn')).toBeVisible({visible:compact});
    await page.locator('#fretmap [data-go=home]').click();await openMenu(page,'routine');
    const toggle=page.locator('#routineMenuBtn'),panel=page.locator('#routineDrawer'),mic=page.locator('#routineMic');
    await expect(toggle).toBeVisible({visible:compact});await expect(panel).toHaveAttribute('aria-hidden',String(compact));
    await expect(mic).toBeInViewport();
    const headerEdges=await page.locator('#routine>.topbar').evaluate(el=>{
      const {left,right}=el.getBoundingClientRect(),style=getComputedStyle(el);
      return [left+parseFloat(style.paddingLeft),right-parseFloat(style.paddingRight)];
    });
    const steps=page.locator('#routineSteps');
    for(const row of compact?[steps]:[steps,panel.locator('.control-panel')]){
      const {x,width}=await row.boundingBox();
      expect(x).toBeCloseTo(headerEdges[0],0);
      expect(x+width).toBeCloseTo(headerEdges[1],0);
    }
    if(compact)await toggle.click();
    await expect(panel).toHaveJSProperty('inert',false);await expect(page.locator('#routineTuner')).toBeInViewport();
    if(compact)await page.locator('#routineMenuClose').click();
    const neck=page.locator('#routineBoard');
    await expect(neck).toHaveCSS('overflow','visible');
    await expect(neck.locator('..')).toHaveCSS('overflow','visible');
    expect((await neck.locator('..').boundingBox()).width).toBeCloseTo(width,0);
    if(width>=1024&&width>height){
      const wood=await neck.locator('[data-neck-texture]').boundingBox();
      expect(wood.width).toBeGreaterThan(mapWidth*.95);
    }
    await expect(page.locator('#routineNext')).toBeInViewport();
    const back=page.locator('#routine [data-go=home]');
    await expect(back).toBeInViewport();
    await expect(back).toBeEnabled();
    if(hasTouch)await back.tap();
    else await back.click();
    await expect(page.locator('#home')).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute('data-screen','home');
  });
}
test('Portrait ukulele neck keeps the same proportions in Map, Penta and Routine',async({page})=>{
  await page.setViewportSize({width:393,height:770});
  await page.addInitScript(()=>localStorage.setItem('fretboard-routine-microphone','off'));
  await page.goto('/?instrument=ukulele&lang=en');await ready(page);
  async function neckRatio(screen){
    const wood=page.locator(`#${screen} [data-neck-texture]`);
    await expect(wood).toBeVisible();
    const {width,height}=await wood.boundingBox();
    return width/height;
  }
  await openMenu(page,'fretmap');
  const expected=await neckRatio('fretmap');
  await page.locator('#fretmap [data-go=home]').click();await openMenu(page,'pentatonic');
  expect(await neckRatio('featureBoard')).toBeCloseTo(expected,3);
  await page.locator('#featureBoard [data-go=home]').click();await openMenu(page,'routine');
  for(const exercise of ['root','scale','penta','triads','chords']){
    await page.locator(`#routineSteps [data-exercise="${exercise}"]`).click();
    expect(await neckRatio('routine')).toBeCloseTo(expected,3);
    await expect(board(page).locator('[data-fret-label="12"]')).toBeInViewport();
    await expect(page.locator('#routineNext')).toBeInViewport();
  }
});
test('Fretboard exercises use the Map heading and keep the target halo on the current notes',async({page})=>{
  await start(page);
  const heading=page.locator('#routineHeading'),title=page.locator('#routineHeadingTitle');
  const description=page.locator('#routineDescription'),summary=page.locator('#routineSummary');
  const neck=board(page);
  await expect(title).toHaveText('La mineur');
  await expect(page.locator('#routineHint')).toHaveText('Trouvez la fondamentale');
  await expect(page.locator('#routineProgress')).toBeHidden();
  await expect(description).toHaveCSS('text-transform','uppercase');
  const fontSize=await description.evaluate(el=>getComputedStyle(el).fontSize);
  expect(parseFloat(fontSize)).toBeGreaterThanOrEqual(11);
  for(const [exercise,targets] of [['scale',1],['penta',1],['triads',3]]){
    await page.locator(`#routineSteps [data-exercise="${exercise}"]`).click();
    await expect(heading).toBeFocused();
    await expect(title).toHaveText('La mineur');
    await expect(summary).toBeHidden();
    await expect(description).toContainText('1 /');
    const halo=neck.locator('[data-state=target] .neck-note-halo');
    await expect(halo).toHaveCount(targets);
    await expect(halo.first()).toHaveCSS('animation-name','routine-note-ping');
    await neck.click();
    await expect(description).toContainText('2 /');
    await expect(neck.locator('[data-state=played] .neck-note-halo').first()).toHaveCSS('animation-name','none');
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(neck.locator('[data-state=target] .neck-note-halo')).toHaveCSS('animation-name','none');
  await page.locator('#routine [data-go=home]').click();await openMenu(page,'fretmap');
  const mapDescription=page.locator('#fretmap .screen-context');
  await expect(mapDescription).toHaveCSS('font-size',fontSize);
  await expect(mapDescription).toHaveCSS('text-transform','uppercase');
});
test('Guitar roots remember played positions, clear the outward path and highlight each return target',async({page})=>{
  await start(page);
  const outward=['0','2','5','5','7','10','12'];
  await expect(board(page).locator('[data-state=target] text')).toHaveText('La');
  await expect.poll(()=>positions(page)).toEqual(outward);
  await board(page).focus();await page.keyboard.press('Enter');
  await expect(board(page).locator('[data-state=played] text')).toHaveText(['La']);
  await expect(page.locator('#routineNext')).toHaveAccessibleName('Exercice suivant');
  await expect(page.locator('#routineNext .back-icon[aria-hidden="true"]')).toHaveText('→');
  await next(page);
  await expect.poll(()=>positions(page)).toEqual(['12']);
  await expect(page.locator('#routineSummary')).toBeHidden();
  await board(page).focus();await page.keyboard.press('Space');
  await expect(board(page).locator('[data-state=target]')).toHaveAttribute('data-fret','10');
  await expect(board(page).locator('[data-state=target] text')).toHaveText('La');
  await expect(board(page).locator('[data-state=played]')).toHaveAttribute('data-fret','12');
  await expect(board(page)).toHaveAccessibleName(/corde de Si · case 10/);
  const size=page.viewportSize();await page.setViewportSize({width:size.height,height:size.width});await page.clock.runFor(150);
  await expect.poll(()=>positions(page)).toEqual(['10','12']);
  await page.setViewportSize(size);await page.clock.runFor(150);
  await drawer(page,'routine',true);await page.locator('#routineRootReveal').click();await drawer(page,'routine',false);
  await expect.poll(()=>positions(page)).toEqual(outward);
  for(const [string,fret] of [[4,10],[2,7],[5,5],[0,5],[3,2],[1,0]]){
    const target=board(page).locator('[data-state=target]');
    await expect(target).toHaveAttribute('data-string',String(string));
    await expect(target).toHaveAttribute('data-fret',String(fret));
    await board(page).click();
  }
  await expect(page.locator('#routineTransition')).toBeVisible();
  await page.clock.runFor(2800);
  await expect(page.locator('#routineSteps button').nth(1)).toHaveAttribute('aria-current','step');
  await page.locator('#routineSteps button').first().click();
  await expect.poll(()=>positions(page)).toEqual(outward);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('Rhythm shows four beats per mobile row and keeps feedback and controls visible',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('fretboard-rhythm-microphone','off'));
  await page.goto('/?instrument=guitar&lang=fr');await ready(page);await openMenu(page,'rhythm');
  const footerTop=(await page.locator('#rhythmNext').boundingBox()).y;
  await expect(page.locator('#rhythmHeadingTitle')).toHaveText('Pulsation');
  const beatRows=()=>page.locator('#rhythmScore .rhythm-beat').evaluateAll(beats=>{
    const rows=new Map();
    for(const beat of beats){
      const y=beat.getAttribute('y');
      if(!rows.has(y))rows.set(y,[]);
      rows.get(y).push(Number(beat.textContent));
    }
    return [...rows.values()];
  });
  expect(await beatRows()).toEqual([[1,2,3,4]]);
  await expect(page.locator('#rhythmHint')).toHaveText('Main droite · Motif 1 / 3');
  await expect(page.locator('#rhythmRepeatCount')).toHaveText('0 / 3');
  await expect(page.locator('#rhythmRepeatDots span')).toHaveCount(3);
  const guide=page.locator('.rhythm-guide summary');
  await guide.click();await expect(page.locator('#rhythmLegend')).toBeVisible();await guide.click();
  expect((await page.locator('#rhythmRepeatCount').boundingBox()).y).toBeGreaterThan((await page.locator('#rhythmTab').boundingBox()).y);
  await page.locator('#rhythmNext').click();
  await expect(page.locator('#rhythmHeadingTitle')).toHaveText('Folk simple');
  await expect(page.locator('#rhythmHint')).toHaveText('Main droite · Motif 2 / 3');
  expect(Math.abs((await page.locator('#rhythmNext').boundingBox()).y-footerTop)).toBeLessThan(2);
  await page.locator('#rhythmNext').click();
  await expect(page.locator('#rhythmHeadingTitle')).toHaveText('Folk sur huit temps');
  await expect(page.locator('#rhythmScore .rhythm-pick')).toHaveCount(11);
  const compact=await page.evaluate(()=>FretboardControls.compactLayout.matches);
  expect(await beatRows()).toEqual(compact?[[1,2,3,4],[5,6,7,8]]:[[1,2,3,4,5,6,7,8]]);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('Pentatonic progress preserves the neck and its native badges, then triads light three strings together',async({page})=>{
  await start(page);
  await page.locator('#routineSteps button').nth(2).click();
  await expect(page.locator('#routineHeadingTitle')).toHaveText('La mineur');
  const neck=board(page),texture=await neck.locator('[data-neck-texture]').elementHandle();
  for(let i=0;i<4;i++)await neck.click();
  const target=neck.locator('.neck-note[data-state=target]'),played=neck.locator('.neck-note[data-state=played]');
  await expect(target).toHaveAttribute('data-string','1');
  await expect(target).toHaveAttribute('data-fret','7');
  await expect(target.locator('text')).toHaveText('Mi');
  await expect(page.locator('#routineHint')).toContainText('Mi · corde de La · case 7');
  await expect(target.locator('circle[fill="url(#routineNoteGlass)"]')).toHaveAttribute('stroke','#ff3ec9');
  await expect(played.locator('circle[fill="url(#routineNoteGlass)"][stroke="#969696"]')).toHaveCount(4);
  await expect(played.locator('text')).toHaveText(['Sol','La','Do','Ré']);
  await expect(neck.locator('.routine-path')).toHaveCount(1);
  expect(await texture.evaluate(node=>node.isConnected)).toBe(true);
  await page.locator('#routineSteps button').nth(3).click();
  await expect(target).toHaveCount(3);
  const strings=await target.evaluateAll(nodes=>nodes.map(node=>node.dataset.string));
  expect(new Set(strings).size).toBe(3);
  await neck.click();
  await expect(target).toHaveCount(1);
});
for(const [instrument,frets] of [['bass-4',['0','2','5','7','12']],['ukulele',['0','2','5','9','12']]]){
  test(`${instrument} plays A roots from the nut to fret 12`,async({page})=>{
    await start(page,{instrument});
    await expect(page.locator('#routineHeadingTitle')).toHaveText('La mineur');
    await expect(page.locator('#routineSummary')).toBeHidden();
    await expect.poll(()=>positions(page)).toEqual(frets);
    await next(page);await expect(page.locator('#routineSteps button').nth(1)).toHaveAttribute('aria-current','step');
  });
}
const chromaticRoots=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
for(let first=0;first<chromaticRoots.length;first+=3){
  const group=chromaticRoots.slice(first,first+3);
  test(`Changing the guitar key or quality recalculates root positions from the nut for ${group.join(', ')}`,async({page})=>{
    test.slow();
    await start(page,{locale:'en',unlocked:true});
    const tuning=[4,9,2,7,11,4];
    for(const root of group){
      const pc=chromaticRoots.indexOf(root);
      const frets=tuning.flatMap(open=>open===pc?[0,12]:[(pc-open+12)%12]).sort((a,b)=>a-b).map(String);
      for(const quality of ['minor','major']){
        await drawer(page,'routine',true);
        await choose(page,'routineRootControls','data-value',root);await choose(page,'routineQualityControls','data-value',quality);
        await drawer(page,'routine',false);
        await expect(page.locator('#routineHeadingTitle')).toHaveText(`${root} ${quality}`);
        await expect.poll(()=>positions(page)).toEqual(frets);
        await expect(page.locator('#routineRootReveal')).toBeHidden();
      }
    }
  });
}
