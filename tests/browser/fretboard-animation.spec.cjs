const {test,expect,configure,ready,openMenu,home}=require('./fixtures.cjs');

async function clickAndInspect(page,board,control){
  return page.evaluate(({board,control})=>{
    document.querySelector(control).click();
    const svg=document.querySelector(board);
    const moving=selector=>[...svg.querySelectorAll(selector)].some(node=>node.getAnimations().some(animation=>{
      const frames=animation.effect.getKeyframes();
      return animation.effect.getTiming().duration===480&&frames[0].transform!==frames.at(-1).transform;
    }));
    return {notes:moving('.neck-note'),segments:moving('[data-motion-kind=segment]'),guides:moving('[data-motion-kind=guide]')};
  },{board,control});
}

test('Shared fretboard motion follows actual notes on Penta, Map, Triads and CAGED',async({page})=>{
  await configure(page,{unlocked:true});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/?instrument=guitar&lang=en');await ready(page);
  await openMenu(page,'pentatonic');
  const feature='#featureFretboard';
  const penta=await clickAndInspect(page,feature,'#rootControls [data-root=B]');
  expect(penta).toEqual({notes:true,segments:true,guides:true});
  await expect(page.locator('#featureTitle')).toHaveText('B MINOR');
  await expect(page.locator('#rootControls button.active')).toHaveAttribute('data-root','B');
  await expect(page.locator(feature+' .neck-note[data-string="0"][data-fret="7"] text')).toHaveText('B');
  await expect.poll(()=>page.locator(feature+' [data-fretboard-motion-exit]').count()).toBe(0);
  // Rapid selection changes must never leave duplicate playable notes.
  await page.evaluate(()=>{
    document.querySelector('#rootControls [data-root=C]').click();
    document.querySelector('#rootControls [data-root=D]').click();
  });
  await expect(page.locator('#featureTitle')).toHaveText('D MINOR');
  const positions=await page.locator(feature+' .neck-note').evaluateAll(nodes=>nodes.map(n=>n.dataset.string+':'+n.dataset.fret));
  expect(new Set(positions).size).toBe(positions.length);
  await home(page,'featureBoard');await openMenu(page,'triads');
  expect((await clickAndInspect(page,feature,'#rootControls [data-root=E]')).notes).toBe(true);
  await clickAndInspect(page,feature,'#featurePositionButtons [data-value=DGB]');
  await expect(page.locator(feature+' .neck-note[data-string="5"]')).toHaveCount(0);
  await home(page,'featureBoard');await openMenu(page,'caged');
  await clickAndInspect(page,feature,'#featurePositionButtons [data-value=E]');
  expect((await clickAndInspect(page,feature,'#rootControls [data-root=F]')).notes).toBe(true);
  await home(page,'featureBoard');await openMenu(page,'fretmap');
  await clickAndInspect(page,'#mapFretboard','#mapNoteControls [data-map-note=A]');
  expect((await clickAndInspect(page,'#mapFretboard','#mapNoteControls [data-map-note=B]')).notes).toBe(true);
  const mapNotes=page.locator('#mapFretboard .neck-note');
  expect(await mapNotes.count()).toBeGreaterThan(0);
  await expect(mapNotes.locator('text')).toHaveText(Array(await mapNotes.count()).fill('B'));
});

test('Reduced motion renders the final state without animated or departing notes',async({page})=>{
  await configure(page,{unlocked:true});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?instrument=guitar&lang=en');await ready(page);await openMenu(page,'pentatonic');
  const result=await clickAndInspect(page,'#featureFretboard','#rootControls [data-root=B]');
  expect(result).toEqual({notes:false,segments:false,guides:false});
  await expect(page.locator('#featureTitle')).toHaveText('B MINOR');
  await expect(page.locator('#featureFretboard [data-fretboard-motion-exit]')).toHaveCount(0);
});
