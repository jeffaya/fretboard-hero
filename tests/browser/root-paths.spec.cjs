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
test('Routine uses the Map toolbar and full-width neck across desktop, tablet and phone layouts',async({page})=>{
  test.slow();
  await page.addInitScript(()=>localStorage.setItem('fretboard-routine-microphone','off'));
  await page.goto('/?instrument=guitar&lang=fr');await ready(page);
  for(const [width,height,compact] of [[1920,1080,false],[1920,900,false],[1440,900,false],[1366,768,false],[1024,768,false],[820,1180,false],[768,1024,false],[932,430,true],[393,852,true]]){
    await page.setViewportSize({width,height});
    await openMenu(page,'fretmap');
    const map=page.locator('#mapFretboard'),mapWidth=(await map.locator('[data-neck-texture]').boundingBox()).width;
    await expect(page.locator('#mapMenuBtn')).toBeVisible({visible:compact});
    await page.locator('#fretmap [data-go=home]').click();await openMenu(page,'routine');
    const toggle=page.locator('#routineMenuBtn'),panel=page.locator('#routineDrawer'),mic=page.locator('#routineMic');
    await expect(toggle).toBeVisible({visible:compact});await expect(panel).toHaveAttribute('aria-hidden',String(compact));
    await expect(mic).toBeInViewport();
    if(compact)await toggle.click();
    await expect(panel).toHaveJSProperty('inert',false);await expect(page.locator('#routineTuner')).toBeInViewport();
    if(compact)await page.locator('#routineMenuClose').click();
    const neck=page.locator('#routineBoard');
    expect((await neck.locator('..').boundingBox()).width).toBeCloseTo(width,0);
    if(width>=1024&&width>height){
      const wood=await neck.locator('[data-neck-texture]').boundingBox();
      expect(wood.width).toBeGreaterThan(mapWidth*.95);
    }
    await expect(page.locator('#routineNext')).toBeInViewport();
    await page.locator('#routine [data-go=home]').click();
  }
});
test('Root uses the Map title layout and gives the cue space to the neck',async({page})=>{
  await start(page);
  const title=page.locator('#routineHeadingTitle'),hint=page.locator('#routineRootHint');
  await expect(title).toHaveText('La mineur');
  await expect(hint).toHaveText('Trouvez la fondamentale');
  await expect(hint).toBeVisible();
  expect((await hint.boundingBox()).y).toBeGreaterThan((await title.boundingBox()).y);
  const cue=page.locator('#routine .routine-cue');
  await expect(cue).toBeHidden();
  const rootHeight=(await board(page).locator('..').boundingBox()).height;
  const steps=page.locator('#routineSteps button');
  await steps.nth(1).click();
  await expect(cue).toBeVisible();
  await expect(hint).toBeHidden();
  await expect(title).toHaveText('ROUTINE QUOTIDIENNE');
  const scaleHeight=(await board(page).locator('..').boundingBox()).height;
  expect(rootHeight-scaleHeight).toBeGreaterThanOrEqual((await cue.boundingBox()).height-1);
  await steps.first().click();
  await expect(page.locator('#routineHeading')).toBeFocused();
  await expect(title).toHaveText('La mineur');
  await expect(cue).toBeHidden();
});
test('Quiz and the scale exercise use the same localized musical label',async({page})=>{
  await start(page);
  await page.locator('#routineSteps button').nth(1).click();
  const routineKey=page.locator('#routineKey'),quizKey=page.locator('#quizChord');
  const labelStyle=node=>{
    const style=getComputedStyle(node);
    return [style.color,style.fontFamily,style.fontStyle,style.fontWeight,style.textShadow,style.backgroundColor,style.borderColor];
  };
  const expected=await page.evaluate(()=>FretboardI18n.keyName('A','minor'));
  expect(expected).toBe('La mineur');
  await expect(routineKey).toHaveText(expected);
  const style=await routineKey.evaluate(labelStyle);
  await page.locator('#routine [data-go=home]').click();await openMenu(page,'quiz');
  await page.evaluate(()=>{Math.random=()=>0});
  await page.locator('#startQuizButton').click();
  await expect(quizKey).toHaveText('La');
  expect(await quizKey.evaluate(labelStyle)).toEqual(style);
});
test('Guitar roots remember played positions, clear the outward path and highlight each return target',async({page})=>{
  await start(page);
  const outward=['0','2','5','5','7','10','12'];
  await expect(board(page).locator('[data-state=target] text')).toHaveText('La');
  await expect.poll(()=>positions(page)).toEqual(outward);
  const footerTop=(await page.locator('#routineNext').boundingBox()).y;
  await board(page).focus();await page.keyboard.press('Enter');
  await expect(board(page).locator('[data-state=played] text')).toHaveText(['La']);
  await expect(page.locator('#routineNext')).toHaveText('Retour →');
  await next(page);
  await expect.poll(()=>positions(page)).toEqual(['12']);
  await expect(page.locator('#routine .routine-cue')).toBeHidden();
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
  await page.locator('#routineSteps button').last().click();
  await expect(page.locator('#routineTitle')).toHaveText('Échauffement main droite');
  await expect(page.locator('#routinePosition')).toHaveText('Un accord au choix, ou les cordes étouffées.');
  await expect(page.locator('#routinePatternSteps li')).toHaveCount(3);
  await expect(page.locator('#routineRepeatCount')).toHaveText('0 / 3');
  await expect(page.locator('#routineRepeatDots span')).toHaveCount(3);
  await expect(page.locator('#routineLegend')).toBeVisible();
  expect((await page.locator('#routineRepeatCount').boundingBox()).y).toBeGreaterThan((await page.locator('#routineRhythmTab').boundingBox()).y);
  await page.locator('#routineNext').click();
  await expect(page.locator('#routinePatternSteps li').nth(1)).toHaveAttribute('aria-current','step');
  expect(Math.abs((await page.locator('#routineNext').boundingBox()).y-footerTop)).toBeLessThan(2);
  await page.locator('#routineSteps button').first().click();
  await expect.poll(()=>positions(page)).toEqual(outward);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('Pentatonic progress preserves the neck and its native badges, then triads light three strings together',async({page})=>{
  await start(page);
  await page.locator('#routineSteps button').nth(2).click();
  await expect(page.locator('#routineContext')).toHaveText('Pentatonique La mineur');
  const neck=board(page),texture=await neck.locator('[data-neck-texture]').elementHandle();
  for(let i=0;i<4;i++)await neck.click();
  const target=neck.locator('.neck-note[data-state=target]'),played=neck.locator('.neck-note[data-state=played]');
  await expect(target).toHaveAttribute('data-string','1');
  await expect(target).toHaveAttribute('data-fret','7');
  await expect(target.locator('text')).toHaveText('Mi');
  await expect(page.locator('#routinePosition')).toHaveText('corde de La · case 7');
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
    await expect(page.locator('#routine .routine-cue')).toBeHidden();
    await expect.poll(()=>positions(page)).toEqual(frets);
    await next(page);await expect(page.locator('#routineSteps button').nth(1)).toHaveAttribute('aria-current','step');
  });
}
test('Changing the guitar key or quality recalculates the root positions from the nut',async({page})=>{
  test.slow();
  await start(page,{locale:'en',unlocked:true});
  const tuning=[4,9,2,7,11,4];
  for(const [pc,root] of ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'].entries()){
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
