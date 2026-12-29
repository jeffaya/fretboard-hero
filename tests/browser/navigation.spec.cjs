const {test,expect,ready,openMenu,installStore}=require('./fixtures.cjs');
const commonRoutes = {pentatonic:'pentatonic', fretmap:'fretboard-map', quiz:'quiz', routine:'routine', rhythm:'rhythm', keyfinder:'key-finder', tuner:'tuner', circle:'circle-of-fifths'};
const instruments = {guitar:{triads:'triads',caged:'caged'}, 'bass-4':{arpeggios:'arpeggios',chords:'chords'}, ukulele:{triads:'triads',chords:'chords'}};
async function loaded(page){await expect(page.locator('body')).toHaveAttribute('aria-busy','false');await expect(page.locator('#startupLoader')).toBeHidden()}
async function closeButton(page,panel){
 const button=page.locator(`${panel} .ui-modal-close`);await expect(button).toBeVisible();
 // Read both rectangles in one frame, even if the panel is still sliding into place.
 await button.click({trial:true});
 const {bounds,container}=await button.evaluate((node,selector)=>({
   bounds:node.getBoundingClientRect().toJSON(),
   container:node.closest(selector).getBoundingClientRect().toJSON()
 }),panel);
 // Firefox can report 43.999984px for a 44px control; compare at CSS hundredth precision.
 expect(Math.round(bounds.width*100)/100).toBeGreaterThanOrEqual(44);expect(Math.round(bounds.height*100)/100).toBeGreaterThanOrEqual(44);
 expect(container.x+container.width-bounds.x-bounds.width).toBeLessThan(12);expect(bounds.y-container.y).toBeLessThan(12);
 const style=await button.evaluate(node=>{const s=getComputedStyle(node);return {background:s.backgroundColor,border:s.borderTopWidth,shadow:s.boxShadow,color:s.color}});
 expect(style).toEqual({background:'rgba(0, 0, 0, 0)',border:'0px',shadow:'none',color:'rgb(255, 255, 255)'});
 expect(await button.locator('svg').evaluate(node=>node.getBoundingClientRect().width)).toBeLessThanOrEqual(20);
 await button.click();
}

test('Home keeps the four feature groups in order at phone, tablet and desktop widths', async ({page}) => {
  for (const [instrument,lang] of [['guitar','en'],['guitar','fr'],['bass-4','ar'],['ukulele','de']]) {
    await page.goto('/?lang=' + lang + '&instrument=' + instrument);
    await ready(page);
    const messages = require('../../web/locales/' + lang + '.json');
    const harmony = instrument === 'bass-4' ? ['Arpeggios','Chords'] : ['Triads',instrument === 'guitar' ? 'CAGED' : 'Chords'];
    await expect(page.locator('#home [data-family="fretboard"] strong')).toHaveText(['Penta',...harmony,'Map'].map(key => messages[key]));
    await expect(page.locator('[data-feature-slot="fundamentals"] strong')).toHaveText(messages.Fundamentals);
    for (const [width, height] of [[320,740], [390,844], [844,390], [768,1024], [1440,900]]) {
      await page.setViewportSize({width, height});
      const layout = await page.locator('#home').evaluate(home => {
        const groups = [...home.querySelectorAll('.home-action-group')];
        return {
          phone: matchMedia('(width < 600px), (pointer:coarse) and (orientation:landscape) and (width <= 1000px) and (height <= 600px)').matches,
          overflows: home.scrollWidth > home.clientWidth,
          groups: groups.map(group => ({
            family: group.dataset.family,
            accent: getComputedStyle(group).getPropertyValue('--ui-accent').trim(),
            cards: [...group.querySelectorAll('a')].map(card => {
              const {x, y, width, bottom} = card.getBoundingClientRect();
              const image = card.querySelector('img');
              return {id: card.dataset.featureSlot, x, y, width, bottom, overflow: card.scrollWidth > card.clientWidth + 1, image: image.complete && image.naturalWidth > 0};
            })
          }))
        };
      });
      expect(layout.overflows).toBe(false);
      expect(layout.groups.map(g => g.family)).toEqual(['fretboard','training','tools','theory']);
      expect(new Set(layout.groups.map(g => g.accent)).size).toBe(4);
      expect(layout.groups.map(g => g.cards.map(c => c.id))).toEqual([
        ['pentatonic','triads','caged','fretmap'], ['quiz','routine','rhythm'], ['keyfinder','tuner'], ['circle','fundamentals']
      ]);
      for (const {cards} of layout.groups) {
        const columns = layout.phone ? 1 : width < 1000 ? 2 : 4;
        for (let i=0; i<cards.length; i++) {
          expect(cards[i].image).toBe(true);
          expect(cards[i].overflow).toBe(false);
          expect(cards[i].width).toBeCloseTo(cards[0].width, 0);
          if (i >= columns) {
            expect(cards[i].y).toBeGreaterThanOrEqual(cards[i-columns].bottom);
            expect(cards[i].x).toBeCloseTo(cards[i-columns].x, 0);
          }
          if (i % columns) expect(cards[i].y).toBeCloseTo(cards[i-1].y, 0);
        }
      }
    }
  }
});

for(const [instrument, variants] of Object.entries(instruments)) test(`${instrument}: menu links open the right exercise directly and after reload`, async ({page}) => {
  test.setTimeout(180000);
  const prefix = '/' + (instrument === 'bass-4' ? 'bass' : instrument) + '/';
  await page.addInitScript(() => {localStorage.setItem('fretboard-routine-microphone','off');localStorage.setItem('fretboard-tuner-microphone','off')});
  await page.goto('/?instrument='+instrument+'&lang=fr'); await ready(page);
  const hrefs = await page.locator('#home [data-feature-slot]:not(.guide-card)').evaluateAll(links =>
    Object.fromEntries(links.map(a => [a.dataset.go || 'tuner', a.getAttribute('href')])));
  const routes = {...commonRoutes, ...variants};
  expect(Object.keys(hrefs).sort()).toEqual(Object.keys(routes).sort());
  for(const [screen,slug] of Object.entries(routes)) {
    const path = prefix+slug;
    expect(hrefs[screen]).toBe(path+'?lang=fr');
    const feature = ['pentatonic','triads','arpeggios','chords','caged'].includes(screen);
    const surface = feature ? '#featureBoard' : screen === 'tuner' ? '.tuner-dialog' : '#'+screen;
    await test.step('Open '+hrefs[screen], async () => {
      await page.goto(hrefs[screen]); await loaded(page);
      await expect(page.locator(surface)).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-instrument',instrument);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href','https://fretboard-hero.com'+path+'?lang=fr');
      await expect(page.locator('link[rel="alternate"][hreflang="ru"]')).toHaveAttribute('href','https://fretboard-hero.com'+path+'?lang=ru');
    });
    await test.step('Reload '+hrefs[screen], async () => {
      await page.reload(); await loaded(page); await expect(page.locator(surface)).toBeVisible();
    });
  }
});

test('A direct bass Rhythm link is usable while the home wordmark is pending', async ({page}) => {
  const wordmark = '**/assets/home/product-wordmarks.webp';
  const pending = Promise.withResolvers();
  await page.route(wordmark, route => pending.resolve(route));
  await page.addInitScript(() => localStorage.setItem('fretboard-rhythm-microphone','off'));
  await page.goto('/bass/rhythm?lang=fr', {waitUntil:'domcontentloaded'});
  const artwork = await pending.promise;
  try {
    await loaded(page);
    await expect(page.locator('#rhythm')).toBeVisible();
    await page.locator('#rhythm [data-go="home"]').click();
    await ready(page);
  } finally {
    await artwork.continue();
  }
});

test('Translated metadata follows the active screen and instrument when using browser history',async({page})=>{
 for(const [lang,instrument] of [['ar','guitar'],['bn','bass-4'],['ru','ukulele']]){
  await page.goto('/?instrument='+instrument+'&lang='+lang);await ready(page);
  const query=instrument==='guitar'?'?lang='+lang:'?instrument='+instrument+'&lang='+lang;
  const home='https://fretboard-hero.com/'+query;
  const canonical=page.locator('link[rel="canonical"]');
  await expect(canonical).toHaveAttribute('href',home);
  await openMenu(page,'fretmap');
  const map='https://fretboard-hero.com/'+(instrument==='bass-4'?'bass':instrument)+'/fretboard-map?lang='+lang;
  await expect(canonical).toHaveAttribute('href',map);
  await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(15);
  await expect(page.locator('link[rel="alternate"][hreflang="'+lang+'"]')).toHaveAttribute('href',map);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content',map);
  const data=JSON.parse(await page.locator('#productStructuredData').textContent());
  expect(data.url).toBe(map);expect(data.inLanguage).toBe(lang);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content',data.description);
  await page.goBack();
  await expect(canonical).toHaveAttribute('href',home);
 }
});

test('Links preserve new-tab behavior, and browser back/forward restores the selected section',async({page})=>{
 await page.goto('/?instrument=bass-4&lang=en');await ready(page);
 const href=await page.locator('#home [data-go="arpeggios"]').getAttribute('href');
 expect(href).toBe('/bass/arpeggios?lang=en');
 const popup=await page.context().newPage();await popup.goto(href);await loaded(popup);await expect(popup.locator('#featureBoard')).toBeVisible();await popup.close();
 await openMenu(page,'arpeggios');await expect(page).toHaveURL(/\/bass\/arpeggios\?/);
 await page.goBack();await expect(page.locator('#home')).toBeVisible();
 await page.goForward();await expect(page.locator('#featureBoard')).toBeVisible();
 await page.locator('#featureBoard [data-go="home"]').click();expect(new URL(page.url()).searchParams.get('instrument')).toBe('bass-4');
 await expect(page.locator('#home')).toBeVisible();
});

test('Every modal has a reachable top-right close cross, including quiz results and routine transitions',async({page})=>{
 await page.addInitScript(()=>{localStorage.setItem('fretboard-routine-microphone','off');localStorage.setItem('fretboard-tuner-microphone','off')});
 await page.goto('/?lang=en');await ready(page);
 await page.clock.install({time:new Date('2025-01-01T10:00:00Z')});
 await page.locator('#homeTuner').click();await closeButton(page,'.tuner-dialog');await expect(page.locator('.tuner-dialog')).toBeHidden();
 await expect(page.locator('#homeTuner')).toBeFocused();
 await page.locator('.home-footer button.home-footer-link:not(.language-trigger)').click();await closeButton(page,'.premium-dialog');await expect(page.locator('.premium-overlay')).toBeHidden();
 await openMenu(page,'quiz');await closeButton(page,'#quizIntroView');await expect(page.locator('#home')).toBeVisible();
 await openMenu(page,'quiz');await page.locator('#introRankLadder').click();await closeButton(page,'#rankLadderView');await expect(page.locator('#resultModal')).not.toHaveClass(/show/);
 await openMenu(page,'quiz');await page.locator('#startQuizButton').click();await page.clock.fastForward(61000);
 await closeButton(page,'#quizResultView');await expect(page.locator('#home')).toBeVisible();
 await page.clock.fastForward(61000);await expect(page.locator('#resultModal')).not.toHaveClass(/show/);
 await openMenu(page,'routine');
 // Keep the 2.6-second auto-advance from racing the real close-button interaction.
 await page.clock.pauseAt(new Date('2025-01-01T10:05:00Z'));
 await page.locator('#routineNext').click();await page.clock.runFor(400);
 await closeButton(page,'#routineTransition');await expect(page.locator('#routineTransition')).toBeHidden();await expect(page.locator('#routineNext')).toBeEnabled();
 // Closing the transition starts the return pass. The original timer must not advance it again.
 await expect(page.locator('#routineRootReveal')).toHaveJSProperty('hidden',false);
 await page.clock.fastForward(3000);
 await expect(page.locator('#routineSteps [aria-current=step]')).toHaveAttribute('data-exercise','root');
 await expect(page.locator('#routineRootReveal')).toHaveJSProperty('hidden',false);
});

test('Native in-app navigation keeps local asset URLs and the purchase close button restores focus',async({page})=>{
 await installStore(page,{platform:'ios',owned:false});await page.goto('/?instrument=guitar&lang=en');await ready(page);
 const url=page.url();await openMenu(page,'pentatonic');expect(page.url()).toBe(url);
 await page.locator('#featureBoard [data-go="home"]').click();
 const trigger=page.locator('.home-footer button.home-footer-link:not(.language-trigger)');await trigger.click();
 await closeButton(page,'.premium-dialog');await expect(page.locator('.premium-overlay')).toBeHidden();await expect(trigger).toBeFocused();
});
