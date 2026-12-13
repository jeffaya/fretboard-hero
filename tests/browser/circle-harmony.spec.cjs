const {test, expect, home} = require('./fixtures.cjs');

for (const [route, tuning] of [
  ['guitar', ['E', 'A', 'D', 'G', 'B', 'E']],
  ['bass', ['E', 'A', 'D', 'G']],
  ['ukulele', ['G', 'C', 'E', 'A']]
]) {
  test(`Circle chord selection, diagram and transposition on ${route}`, async ({page}) => {
    await page.goto(`/${route}/circle-of-fifths?lang=en`);
    const panel = page.locator('#circleHarmony');
    const family = panel.locator('.fh-family button');
    const previousKey = page.locator('#circlePrevious'), nextKey = page.locator('#circleNext');
    await expect(previousKey).toHaveText('F');
    await expect(nextKey).toHaveText('G');
    await expect(previousKey).toHaveAccessibleName('Previous key · F major');
    await expect(nextKey).toHaveAccessibleName('Next key · G major');
    await expect(family.locator('strong')).toHaveText(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°']);
    await expect(family.nth(5)).toHaveAttribute('aria-pressed', 'true');
    await expect(panel.locator('.fh-tones span')).toHaveText(['A', 'C', 'E']);
    const diagram = panel.locator('[data-diagram]');
    await expect(diagram).toBeVisible();
    await expect(diagram.locator('text').filter({hasText: /^[A-G]$/})).toHaveText(tuning);

    await family.first().click();
    await expect(family.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(panel.locator('[data-chord-name]')).toHaveText(/^C major$/i);
    await expect(panel.locator('.fh-tones span')).toHaveText(['C', 'E', 'G']);
    await expect(panel.locator('[data-shared]')).toContainText('Am');

    await panel.locator('[data-next]').click();
    await expect(panel.locator('[data-key]')).toHaveText(/^G major$/i);
    await expect(previousKey).toHaveText('C');
    await expect(nextKey).toHaveText('D');
    await expect(family.locator('strong')).toHaveText(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F♯°']);
    await family.last().click();
    await expect(panel.locator('.fh-tones span')).toHaveText(['F♯', 'A', 'C']);
    await page.locator('#circleWheel').press('ArrowLeft');
    await expect(panel.locator('[data-key]')).toHaveText(/^C major$/i);
    await expect(panel.locator('.fh-tones span')).toHaveText(['B', 'D', 'F']);
    await expect(previousKey).toHaveText('F');
    await expect(nextKey).toHaveText('G');
    await previousKey.click();
    await expect(panel.locator('[data-key]')).toHaveText(/^F major$/i);
    await expect(previousKey).toHaveText('B♭');
    await expect(nextKey).toHaveText('C');
    await nextKey.click();
    await expect(panel.locator('[data-key]')).toHaveText(/^C major$/i);
    await expect(previousKey).toHaveText('F');
    await expect(nextKey).toHaveText('G');
    const overflow = await panel.evaluate(node => node.scrollWidth - node.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

for (const [lang, initial, afterPrevious] of [
  ['fr', ['Fa', 'Sol'], ['Si♭', 'Do']],
  ['ja', ['ファ', 'ソ'], ['シ♭', 'ド']]
]) {
  test('Circle wheel navigation uses localized note names in '+lang, async ({page}) => {
    await page.goto('/guitar/circle-of-fifths?lang='+lang);
    const previous = page.locator('#circlePrevious'), next = page.locator('#circleNext');
    await expect(previous).toHaveText(initial[0]);
    await expect(next).toHaveText(initial[1]);
    await previous.click();
    await expect(previous).toHaveText(afterPrevious[0]);
    await expect(next).toHaveText(afterPrevious[1]);
    await next.click();
    await expect(previous).toHaveText(initial[0]);
    await expect(next).toHaveText(initial[1]);
  });
}

test('Circle plays the selected voicing, advances through a cadence and cancels playback on exit', async ({page}) => {
  await page.addInitScript(() => {
    window.circleNotesStarted = 0;
    for (const Type of [OscillatorNode, AudioBufferSourceNode]) {
      const start = Type.prototype.start;
      Type.prototype.start = function(...args) {
        window.circleNotesStarted++;
        return start.apply(this, args);
      };
    }
  });
  await page.goto('/guitar/circle-of-fifths?lang=en');
  const panel = page.locator('#circleHarmony');
  const track = panel.locator('.fh-track button');
  const play = panel.locator('[data-play]');
  await expect(panel.locator('[data-key]')).toHaveText(/^C major$/i);
  await panel.locator('[data-listen]').click();
  await expect.poll(() => page.evaluate(() => window.circleNotesStarted)).toBeGreaterThan(0);
  await panel.locator('[data-pattern]').selectOption('1');
  await expect(track.locator('small')).toHaveText(['I', 'IV', 'V', 'I']);
  await expect(track.locator('strong')).toHaveText(['C', 'F', 'G', 'C']);
  await track.last().click();
  await expect(track.last()).toHaveAttribute('aria-current', 'step');
  await expect(track.first()).not.toHaveAttribute('aria-current', 'step');
  await page.clock.install();
  await play.click();
  await expect(track.first()).toHaveAttribute('aria-current', 'step');
  await page.clock.runFor(1250);
  await expect(track.nth(1)).toHaveAttribute('aria-current', 'step');
  await expect(panel.locator('.fh-tones span')).toHaveText(['F', 'A', 'C']);
  await page.clock.runFor(3600);
  await expect(track.last()).toHaveAttribute('aria-current', 'step');
  await expect(play).toHaveText(/Play progression/i);

  await play.click();
  await panel.locator('[data-next]').click();
  await expect(play).toHaveText(/Play progression/i);
  await expect(track.locator('strong')).toHaveText(['G', 'C', 'D', 'G']);
  await play.click();
  await home(page, 'circle');
  const notesAtExit = await page.evaluate(() => window.circleNotesStarted);
  await page.clock.runFor(5200);
  expect(await page.evaluate(() => window.circleNotesStarted)).toBe(notesAtExit);
});

for(const route of ['guitar','bass','ukulele']) {
  test('Chord transitions update on '+route,async ({page})=>{
    await page.goto('/'+route+'/circle-of-fifths?lang=en');
    const panel=page.locator('.fh-transitions');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.fh-transition-notes b')).toHaveCount(3);
    await expect(panel.locator('.fh-transition-modes button')).toHaveCount(3);
    await expect(panel.locator('[data-value=barre]')).toHaveCount(0);
    await expect(panel.locator('[data-penta-position]')).toBeVisible();
    await expect(panel.locator('[data-penta-position] b')).toHaveText(/^P[1-5]$/);
    await expect(panel.locator('.fh-penta-guide[data-active=true]')).toHaveCount(1);
    await expect(panel.locator('.fh-penta-window')).toHaveCount(1);
    await expect(panel.locator('.fh-transition-step small')).toHaveCount(3);
    await panel.locator('[data-shape-next]').click();
    await expect(panel.locator('.fh-penta-guide[data-active=true]')).toHaveCount(1);
    await panel.locator('[data-value=positions]').click();
    await expect(panel.locator('[data-penta-position]')).toBeHidden();
    await expect(panel.locator('.fh-penta-guide')).toHaveCount(0);
    await panel.locator('[data-value=overlay]').click();
    await panel.locator('[data-value=beginner]').click();
    await expect(panel.locator('.fh-transition-notes b')).toHaveCount(2);
    await panel.locator('[data-value=advanced]').click();
    await expect(panel.locator('.fh-transition-notes b')).toHaveCount(5);
    await panel.locator('[data-value=penta]').click();
    await expect(panel.locator('[data-value=penta]')).toHaveAttribute('aria-pressed','true');
    await expect(panel.locator('.fh-penta-guide[data-active=true]')).toHaveCount(0);
    expect(await panel.locator('.fh-penta-guide').count()).toBeGreaterThanOrEqual(5);
    await panel.locator('.fh-transition-next').click();
    await expect(panel.locator('.fh-transition-pair strong')).toHaveText(['F','C']);
  });
}

test('Mobile circle scrolls as a normal page with its footer at the end',async({page})=>{
  await page.goto('/guitar/circle-of-fifths?lang=en');
  const footer=page.locator('.circle-footer'),content=page.locator('.circle-content');
  await expect(page.locator('#circleKeyTitle')).toHaveText(/^C major$/i);
  const mobile=await page.evaluate(()=>matchMedia('(max-width:850px), (orientation:landscape) and (max-width:1000px) and (max-height:599px)').matches);
  if(!mobile){await expect(footer).toBeHidden();return;}
  const header=page.locator('#circle > .topbar');
  await expect(header).toBeInViewport();
  await expect(page.locator('#circleWheel')).toBeInViewport();
  await expect(page.locator('#circleWheel')).toHaveCSS('touch-action','pan-y');
  await expect(content).toHaveCSS('overflow-y','visible');
  await expect(page.locator('#circle')).toHaveCSS('overflow-y','visible');
  await expect(footer).toHaveCSS('position','static');
  const layout=await page.evaluate(()=>{
    const footer=document.querySelector('.circle-footer').getBoundingClientRect();
    const last=document.querySelector('.fh-transition-next').getBoundingClientRect();
    const root=document.scrollingElement;
    return {footerTop:footer.top,lastBottom:last.bottom,scrollRange:root.scrollHeight-root.clientHeight,viewport:innerHeight};
  });
  expect(layout.footerTop).toBeGreaterThanOrEqual(layout.lastBottom);
  expect(layout.footerTop-layout.lastBottom).toBeLessThan(80);
  if(layout.footerTop>=layout.viewport)await expect(footer).not.toBeInViewport();
  const originalURL=page.url();
  await page.evaluate(()=>window.scrollTo(0,document.scrollingElement.scrollHeight));
  await expect(footer).toBeInViewport();
  await expect(page.locator('.fh-transition-next')).toBeInViewport();
  if(layout.scrollRange>100)await expect(header).not.toBeInViewport();
  expect(await content.evaluate(node=>node.scrollTop)).toBe(0);
  expect(await page.locator('#circle').evaluate(node=>node.scrollTop)).toBe(0);
  expect(await page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
  await footer.locator('[data-circle-target="circleWheelPanel"]').click();
  await expect(page.locator('#circleWheel')).toBeInViewport();
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(150);
  expect(page.url()).toBe(originalURL);
  await page.evaluate(()=>window.scrollTo(0,0));
  await expect(header).toBeInViewport();
});

test('Mobile circle footer uses the selected language',async({page})=>{
  await page.goto('/guitar/circle-of-fifths?lang=ja');
  await expect(page.locator('#circle')).toBeVisible();
  const footer=page.locator('.circle-footer');
  if(!await footer.isVisible())return;
  await expect(footer.locator('[data-circle-target="circleWheelPanel"]')).toHaveText('五度圏');
  await expect(footer.locator('[data-circle-target="circleTransitions"]')).toHaveText('つなぎ');
  await footer.locator('[data-circle-target="circleTransitions"]').click();
  await expect(page.locator('#circleTransitions > h3')).toHaveText('コード間のつなぎ');
  await expect(page.locator('#circleTransitions > h3')).toBeInViewport();
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toBeInViewport();
});

test('Circle adapts the harmony and transition grid to desktop, tablet and phone widths',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/guitar/circle-of-fifths?lang=en');
  const circle=page.locator('#circle');
  const board=circle.locator('.fh-transition-board svg');
  const mode=circle.locator('[data-value=overlay]');
  await expect(mode).toHaveAttribute('aria-pressed','true');
  const measure=()=>page.evaluate(()=>{
    const rect=selector=>{
      const {x,y,width,height,right,bottom}=document.querySelector(selector).getBoundingClientRect();
      return {x,y,width,height,right,bottom};
    };
    return {
      wheel:rect('#circleWheelPanel'),overview:rect('.fh-overview'),
      detail:rect('.fh-detail'),sequence:rect('.fh-sequence'),
      transitions:rect('#circleTransitions'),board:rect('.fh-transition-board'),
      pair:rect('.fh-transition-pair'),result:rect('.fh-transition-result'),
      content:rect('.circle-content'),
      boardViewWidth:document.querySelector('.fh-transition-board svg').viewBox.baseVal.width,
      expectedFluidWidth:Math.max(370,Math.min(900,Math.round(rect('.fh-transition-board svg').width))),
      overflow:document.querySelector('.circle-content').scrollWidth-document.querySelector('.circle-content').clientWidth
    };
  });

  // Check the final geometry, not just a stale desktop-sized viewBox.
  const expectFluidBoard=()=>expect.poll(async()=>{
    const {boardViewWidth,expectedFluidWidth}=await measure();
    return boardViewWidth>370&&boardViewWidth===expectedFluidWidth;
  }).toBe(true);

  for(const [width,height] of [[1440,900],[1024,768],[768,1024]]){
    await page.setViewportSize({width,height});
    await expectFluidBoard();
    const layout=await measure();
    expect(Math.abs(layout.wheel.y-layout.overview.y)).toBeLessThan(3);
    expect(layout.transitions.y).toBeGreaterThanOrEqual(Math.max(layout.wheel.bottom,layout.overview.bottom)-1);
    expect(Math.abs(layout.transitions.x-layout.wheel.x)).toBeLessThan(3);
    expect(Math.abs(layout.transitions.right-layout.overview.right)).toBeLessThan(3);
    expect(layout.overflow).toBeLessThanOrEqual(1);
    if(width>950){
      expect(layout.detail.right).toBeLessThanOrEqual(layout.sequence.x+1);
      expect(layout.board.right).toBeLessThanOrEqual(layout.result.x+1);
    }else{
      expect(layout.sequence.y).toBeGreaterThanOrEqual(layout.detail.bottom-1);
      expect(layout.board.width/layout.transitions.width).toBeGreaterThan(.9);
      expect(layout.pair.y).toBeGreaterThanOrEqual(layout.board.bottom-1);
      expect(layout.result.y).toBeGreaterThanOrEqual(layout.board.bottom-1);
    }
    await expect(circle.locator('.fh-transition-flow')).toBeVisible();
    await expect(circle.locator('.fh-penta-guide[data-active=true]')).toHaveCount(1);
  }

  for(const [width,height] of [[390,844],[844,390]]){
    await page.setViewportSize({width,height});
    await expect.poll(async()=> (await measure()).boardViewWidth).toBe(370);
    await expect(circle.locator('.fh-transition-flow')).toBeHidden();
    await expect(circle.locator('.circle-footer')).toBeVisible();
    await expect(circle.locator('.fh-overview')).toHaveCSS('display','contents');
    await expect(board).toBeVisible();
    const layout=await measure();
    expect(layout.overflow).toBeLessThanOrEqual(1);
    if(width<height){
      expect(layout.detail.y).toBeGreaterThanOrEqual(layout.wheel.bottom-1);
      expect(layout.sequence.y).toBeGreaterThanOrEqual(layout.detail.bottom-1);
    }
  }

  // Breakpoint changes must preserve the selected voicing and difficulty.
  await circle.locator('[data-value=advanced]').click();
  await expect(circle.locator('.fh-transition-notes b')).toHaveCount(5);
  await circle.locator('[data-shape-next]').click();
  const shape=await circle.locator('[data-shape-label]').textContent();
  await page.setViewportSize({width:1440,height:900});
  await expectFluidBoard();
  await expect(circle.locator('[data-value=advanced]')).toHaveAttribute('aria-pressed','true');
  await expect(circle.locator('[data-shape-label]')).toHaveText(shape);
  await expect(circle.locator('.fh-transition-notes b')).toHaveCount(5);
});
