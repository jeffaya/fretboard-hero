const {test,expect,configure,ready,openMenu,home,drawer,choose,visibleDrawing}=require('./fixtures.cjs');
const instruments=[['guitar',6],['bass-4',4],['ukulele',4]];

for(const [instrument,strings] of instruments){
  const features={guitar:['pentatonic','triads','caged'],'bass-4':['pentatonic','arpeggios','chords'],ukulele:['pentatonic','triads','chords']}[instrument];
  for(const unlocked of [false,true]){
    const tier=unlocked?'premium':'free';
    for(const feature of features)test(`${instrument}: ${tier} ${feature} draws complete shapes and respects root access`,async({page})=>{
      await configure(page,{unlocked});await page.goto(`/?instrument=${instrument}&lang=en`);await ready(page);
      await openMenu(page,feature);
      await expect(page.locator('#featureBoard')).toBeVisible();
      await expect(page.locator('#modeControls')).toHaveCount(0);
      await drawer(page,'feature',true);await choose(page,'rootControls','data-root','C');
      if(unlocked)await expect(page.locator('#featureTitle')).toHaveText('C MINOR');
      else{await expect(page.locator('.premium-dialog')).toBeVisible();await page.locator('.premium-close').click();await expect(page.locator('#featureTitle')).toHaveText('A MINOR')}
      for(const quality of ['major','minor']){
        await drawer(page,'feature',true);await choose(page,'qualityControls','data-quality',quality);
        const last=await page.locator('#featurePositionButtons [data-value]').last().getAttribute('data-value');
        await choose(page,'featurePositionButtons','data-value',last);await drawer(page,'feature',false);
        await visibleDrawing(page,'#featureFretboard',{strings});await expect(page.locator('.premium-overlay')).toBeHidden();
      }
      await home(page,'featureBoard');
    });

    test(`${instrument}: ${tier} Map and Circle remain usable`,async({page})=>{
      await configure(page,{unlocked});await page.goto(`/?instrument=${instrument}&lang=en`);await ready(page);
      await openMenu(page,'fretmap');await visibleDrawing(page,'#mapFretboard',{strings});
      if(!unlocked)await expect(page.locator('#mapFretboard .neck-note text')).toHaveText(Array(await page.locator('#mapFretboard .neck-note').count()).fill('A'));
      await home(page,'fretmap');await openMenu(page,'circle');
      await visibleDrawing(page,'#circleWheel',{notes:false});
      for(let i=0;i<12;i++)await page.locator('#circleNext').click();
      await expect(page.locator('#circleKeyTitle')).toHaveText(/^C major$/i);
      await page.locator('#circlePrevious').click();await expect(page.locator('#circleKeyTitle')).not.toHaveText(/^C major$/i);
      await expect(page.locator('.premium-overlay')).toBeHidden();await home(page,'circle');
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    });
  }

  test(`${instrument}: Quiz draws, scores, rotates, exits cleanly and replays`,async({page})=>{
    await page.goto(`/?instrument=${instrument}&lang=en`);await ready(page);await page.clock.install();
    await openMenu(page,'quiz');await expect(page.locator('#quizIntroView')).toBeVisible();
    await page.locator('#startQuizButton').click();await page.clock.runFor(150);
    await visibleDrawing(page,'#quizFretboard',{strings,notes:false});
    const root=await page.locator('#quizChord').textContent();
    const notes=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    const tuning=instrument==='guitar'?[4,9,2,7,11,4]:instrument==='bass-4'?[4,9,2,7]:[7,0,4,9];
    const zones=page.locator('#quizFretboard .quiz-hit-zone');
    const positions=await zones.evaluateAll(nodes=>nodes.map(n=>({s:+n.dataset.string,f:+n.dataset.fret})));
    const answer=positions.findIndex(({s,f})=>(tuning[s]+f)%12===notes.indexOf(root));
    expect(answer).toBeGreaterThanOrEqual(0);await zones.nth(answer).click();await expect(page.locator('#scoreCount')).toHaveText('100');
    const size=page.viewportSize();await page.setViewportSize({width:size.height,height:size.width});
    await page.clock.runFor(350);await visibleDrawing(page,'#quizFretboard',{strings,notes:false});
    await page.setViewportSize(size);await page.clock.runFor(150);await visibleDrawing(page,'#quizFretboard',{strings,notes:false});
    await home(page,'quiz');await page.clock.fastForward(61000);
    await expect(page.locator('#resultModal')).not.toHaveClass(/show/);
    await openMenu(page,'quiz');await page.locator('#startQuizButton').click();await page.clock.fastForward(61000);
    await expect(page.locator('#quizResultView')).toBeVisible();await expect(page.locator('#resultScore')).toHaveText('0');
    await page.locator('#replayQuiz').click();await page.clock.runFor(150);await visibleDrawing(page,'#quizFretboard',{strings,notes:false});
    await expect(page.locator('#scoreCount')).toHaveText('0');
  });

  test(`${instrument}: all Routine exercises render and manual completion can replay`,async({page})=>{
    await page.addInitScript(()=>{localStorage.setItem('fretboard-routine-microphone','off')});
    await page.goto(`/?instrument=${instrument}&lang=en`);await ready(page);await page.clock.install();await openMenu(page,'routine');
    const steps=page.locator('#routineSteps button');
    const finalSteps={guitar:[],'bass-4':['Arpeggios'],ukulele:['Chords']}[instrument];
    const names=['Root','Scale','Penta','Triads',...finalSteps];
    await expect(steps).toHaveText(names);
    for(let i=0;i<names.length;i++){
      await steps.nth(i).click();
      await visibleDrawing(page,'#routineBoard',{notes:false,minHeight:40});
      await expect(page.locator('#routineNext')).toBeEnabled();
      await expect(page.locator('#routineHeadingTitle')).toHaveText('A minor');
      await expect(page.locator('#routineFinish')).toBeHidden();
      if(instrument==='guitar'&&i===2){
        for(const [context,count] of [['A minor · Diagonal 1 · Ascending',15],['A minor · Diagonal 1 · Returning',14],
          ['A minor · Diagonal 2 · Ascending',15],['A minor · Diagonal 2 · Returning',14]]){
          await expect(page.locator('#routineHint')).toContainText(context.slice(10)+' · Frets '+(context.includes('Diagonal 1')?'0–12':'6–17'));
          await expect(page.locator('#routineNoteProgress')).toHaveText(`1 / ${count}`);
          const frets=page.locator('#routineBoard [data-fret-label]'),first=context.includes('Diagonal 1');
          await expect(frets.first()).toHaveText(first?'0':'6');
          await expect(frets.last()).toHaveText(first?'12':'17');
          await expect(page.locator('#routineBoard [data-state=target]')).toHaveCount(1);
          await expect(steps.nth(2)).toHaveAttribute('aria-current','step');
          await page.locator('#routineNext').click();await page.clock.fastForward(2800);
        }
        await expect(steps.nth(3)).toHaveAttribute('aria-current','step');
      }
    }
    for(let step=0;step<40&&!(await page.locator('#routineFinish').isVisible());step++){
      await page.locator('#routineNext').click();await page.clock.fastForward(2800);
    }
    const finish=page.locator('#routineFinish');
    await expect(finish.getByRole('heading')).toHaveText(/Routine complete!\s*A minor/);
    await expect(finish.getByRole('heading')).toBeFocused();
    await expect(finish.getByText(`${names.length} exercises completed`)).toBeVisible();
    await expect(page.locator('#routineSteps li.is-complete')).toHaveCount(names.length);
    await expect(finish.getByRole('button',{name:'Penta'})).toBeVisible();
    await expect(finish.getByRole('button',{name:'Quiz'})).toBeVisible();

    await page.emulateMedia({reducedMotion:'reduce'});
    const medal=await finish.locator('.routine-medal').boundingBox();
    const progress=await page.locator('#routineSteps').boundingBox();
    expect(medal.y-(progress.y+progress.height),'Space between the completed steps and trophy').toBeGreaterThanOrEqual(12);
    await finish.getByRole('button',{name:'Repeat my routine'}).click();
    await expect(finish).toBeHidden();
    await visibleDrawing(page,'#routineBoard',{notes:false,minHeight:40});await expect(page.locator('#routineHeadingTitle')).toHaveText('A minor');
    await home(page,'routine');
  });
}

for(const [instrument,shortcut,screen] of [['guitar','Penta','featureBoard'],['ukulele','Quiz','quiz']]){
  test(`${instrument}: Rhythm completion shows the trophy, replays, and opens ${shortcut}`,async({page})=>{
    await page.addInitScript(()=>localStorage.setItem('fretboard-rhythm-microphone','off'));
    await page.goto(`/${instrument}/rhythm?lang=en`);
    const finish=page.locator('#rhythmFinish'),next=page.locator('#rhythmNext');
    for(let round=0;round<2;round++){
      await expect(finish).toBeHidden();
      await expect(page.locator('#rhythmHint')).toContainText('1 / 3');
      for(let pattern=0;pattern<3;pattern++)await next.click();
      await expect(page.locator('#rhythmPractice')).toBeHidden();
      await expect(page.locator('#rhythmListening')).toBeHidden();
      await expect(next).toBeHidden();
      await expect(page.locator('#rhythmHeadingTitle')).toHaveText('Rhythm');
      const title=finish.getByRole('heading',{name:'Rhythm complete!',exact:true});
      await expect(title).toBeFocused();
      await expect(finish.getByText('3 exercises completed')).toBeVisible();
      await expect(finish.locator('.routine-medal')).toBeVisible();
      await expect(page.locator('#rhythm .routine-steps')).toBeHidden();
      if(round===0)await finish.getByRole('button',{name:'Play again'}).click();
    }
    await finish.getByRole('button',{name:shortcut}).click();
    await expect(page.locator(`#${screen}`)).toBeVisible();
  });
}

test('Tuner permission denial is readable and the modal can close and reopen',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('Test denial','NotAllowedError')}}));
  await page.goto('/?lang=en');await ready(page);await page.locator('#homeTuner').click();
  await expect(page.locator('.tuner-dialog')).toBeVisible();await expect(page.locator('.tuner-status')).toContainText(/microphone|permission/i);
  await expect(page.locator('.tuner-string')).toHaveCount(6);await page.locator('.tuner-string').first().click();
  await expect(page.locator('.tuner-string').first()).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Escape');await expect(page.locator('.tuner-dialog')).toBeHidden();
  await expect(page.locator('#homeTuner')).toBeFocused();await page.locator('#homeTuner').click();await expect(page.locator('.tuner-dialog')).toBeVisible();
});

test('Language and instrument selection survive reload and Privacy navigation',async({page})=>{
  await page.goto('/?instrument=guitar&lang=en');await ready(page);
  await page.locator('.language-trigger').click();await page.locator('[data-language="fr"]').click();await ready(page);
  await expect(page.locator('html')).toHaveAttribute('lang','fr');
  await page.locator('[data-home-instrument="bass-4"]').click();await ready(page);
  await expect(page).toHaveURL(/instrument=bass-4/);await expect(page.locator('html')).toHaveAttribute('lang','fr');
  await page.reload();await ready(page);await expect(page.locator('[data-home-instrument="bass-4"]')).toHaveAttribute('aria-pressed','true');
  const privacy=page.locator('a[href*="/privacy"]');const url=new URL(await privacy.getAttribute('href'),page.url());
  expect(url.searchParams.get('instrument')).toBe('bass-4');expect(url.searchParams.get('lang')).toBe('fr');
  // Keep the navigation on this checkout; the live public hostname is not under test.
  await page.goto(url.pathname+url.search);await expect(page.locator('article[lang="fr"]')).toBeVisible();
  await expect(page.locator('.brand')).toHaveAttribute('aria-label',/Bass/);
  await page.locator('.brand[data-policy-home]').click();await ready(page);
  await expect(page.locator('html')).toHaveAttribute('data-instrument','bass-4');await expect(page.locator('html')).toHaveAttribute('lang','fr');
});

test('Language picker remains open and reachable when the home footer scrolls out of view',async({page})=>{
  await page.setViewportSize({width:1440,height:600});
  await page.goto('/?instrument=guitar&lang=en');await ready(page);
  const trigger=page.locator('.language-trigger'),menu=page.locator('#language-menu');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded','true');
  await expect(menu).toBeVisible();
  // Reproduce a scroll delivered after the native popover opens.
  await page.locator('#home').evaluate(home=>{
    home.scrollTop=0;
    home.dispatchEvent(new Event('scroll'));
  });
  await expect(trigger).toHaveAttribute('aria-expanded','true');
  await expect(menu).toBeVisible();
  const bounds=await menu.boundingBox(),viewport=page.viewportSize();
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y+bounds.height).toBeLessThanOrEqual(viewport.height+1);
  await menu.locator('[data-language="fr"]').click();
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('lang','fr');
});
