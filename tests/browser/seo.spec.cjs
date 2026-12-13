const {get: getWordmark} = require('../../web/core/product-wordmarks.js');
const {test,expect,visibleDrawing,ready,installStore}=require('./fixtures.cjs');

for(const [locale,route,description,heading,triads,penta] of [
 ['fr','/fr/guitare/','Explications, schémas et conseils','Comprends le manche. Joue ce que tu vois.','triades/','pentatonique/'],
 ['en','/en/guitar/','Explanations, diagrams and tips','Understand the neck. Play what you see.','triads/','pentatonic-scales/']
])test(`Home Music theory card opens the topic index and links between articles (${locale})`,async({page})=>{
 await page.goto(`/?instrument=guitar&lang=${locale}`);await ready(page);
 const guide=page.locator('#home .guide-card');await expect(guide).toBeVisible();
 await expect(guide.locator('strong')).toHaveText(locale==='fr'?'Fondamentaux':'Fundamentals');
 await expect(guide.locator('small')).toHaveText(description);
 await expect(page.locator('[data-feature-slot=pentatonic] small')).toHaveText(require('../../web/locales/'+locale+'.json')['Explore pentatonic positions']);
 await expect(guide).toHaveAttribute('href',route);
 await expect(guide).not.toHaveAttribute('target','_blank');
 await expect.poll(()=>guide.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
 await expect(guide.locator('xpath=ancestor::section[1]')).toHaveAttribute('data-family','theory');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await guide.focus();await page.keyboard.press('Enter');
 await expect(page).toHaveURL(new RegExp(route+'$'));await expect(page.getByRole('heading',{level:1,name:require('../../web/locales/'+locale+'.json')['Music theory']})).toBeVisible();
 await expect(page.locator('[data-theory-card]')).toHaveCount(38);
 await expect(page.locator('.theory-category')).toHaveCount(6);
 await expect(page.locator('body')).toHaveAttribute('data-family','theory');
 await expect(page.locator('#theory-query')).toBeVisible();
 await page.locator('#theory-query').fill('zzzzzzzz');
 await expect(page.locator('[data-theory-card]:visible')).toHaveCount(0);
 await page.locator('#theory-query').fill('');
 await expect(page.locator('[data-theory-card]:visible')).toHaveCount(38);
 await page.locator(`.related-pages a[href="${route+triads}"]`).click();
 await expect(page).toHaveURL(new RegExp(route+triads+'$'));
 await page.locator(`.related-pages a[href="${route+penta}"]`).click();
 await expect(page).toHaveURL(new RegExp(route+penta+'$'));
 await expect(page.locator('.diagram').first()).toBeVisible();
});

for (const platform of ['android','ios']) test(`Native music theory stays inside the app on ${platform}`,async({page,context})=>{
 await installStore(page,{platform,owned:false});
 await page.goto('/?instrument=bass-4&lang=fr');await ready(page);
 await expect(page.locator('body')).toHaveAttribute('data-access','demo');
 const origin=new URL(page.url()).origin;
 await page.locator('.guide-card').click();
 await expect(page).toHaveURL(origin+'/fr/basse/index.html');
 await page.locator('.related-pages .card[href*="triades"]').click();
 await expect(page).toHaveURL(origin+'/fr/basse/triades/index.html');
 const breadcrumb=page.locator('.theory-breadcrumb');
 await expect(breadcrumb.locator('a').first()).toHaveAttribute('href','/fr/basse/index.html');
 await expect(breadcrumb.locator('a').last()).toHaveAttribute('href','/fr/basse/index.html#theory-harmony');
 await breadcrumb.locator('a').last().click();
 await expect(page).toHaveURL(origin+'/fr/basse/index.html#theory-harmony');
 await page.locator('.related-pages .card[href*="triades"]').click();
 await page.locator('.related-pages a[href="/fr/basse/accords/index.html"]').click();
 await page.locator('[data-chord-root="9"]').click();
 await page.locator('.home-footer .language-trigger').click();
 await page.getByRole('menuitemradio',{name:'English',exact:true}).click();
 await expect(page).toHaveURL(origin+'/en/bass/chords/index.html?root=9');
 await expect(page.locator('[data-chord-root="9"]')).toHaveAttribute('aria-pressed','true');
 await page.goBack();
 await expect(page).toHaveURL(origin+'/fr/basse/accords/index.html?root=9');
 await page.locator('[data-exercise-link]').click();
 await expect(page.locator('#featureBoard')).toBeVisible();
 await expect(page.locator('html')).toHaveAttribute('data-instrument','bass-4');
 await expect(page.locator('html')).toHaveAttribute('lang','fr');
 await page.goBack();
 await page.locator('.site-header .nav-back').click();
 await ready(page);
 await expect(page.locator('.guide-card')).toHaveAttribute('href','/fr/basse/index.html');
 expect(new URL(page.url()).origin).toBe(origin);
 expect(context.pages()).toHaveLength(1);
});

test.describe('Public guides without JavaScript',()=>{
 test.use({javaScriptEnabled:false});
 test('French and English guides are readable, linked and usable on the current viewport',async({page,request})=>{
  const sitemap=await request.get('/sitemap.xml');expect(sitemap.status()).toBe(200);
  const allUrls=[...(await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
  expect(allUrls).toContain('/ja/bass/major-pentatonic/');
  const urls=allUrls.filter(p=>/^\/(fr|en)\/(guitare|guitar|basse|bass|ukulele)\/$/.test(p)||/^\/(fr|en)\/(guitare|guitar|basse|bass|ukulele)\/(triades|triads|pentatonique|pentatonic-scales|major-pentatonic|pentatonique-majeure)\/$/.test(p));
  expect(urls.length).toBeGreaterThan(6);
  for(const url of urls){
   const response=await page.goto(url);expect(response.status()).toBe(200);
   await expect(page.locator('html')).toHaveAttribute('lang',url.startsWith('/fr/')?'fr':'en');
   await expect(page.locator('h1')).toBeVisible();
   if(await page.locator('[data-theory-card]').count()){
    await expect(page.locator('[data-theory-card]')).toHaveCount(38);
    await expect(page.locator('[data-theory-card]').first()).toBeVisible();
   }else{
    await expect(page.locator('.content-section').first()).toBeVisible();
    await expect(page.locator('[data-exercise-link]')).toBeVisible();
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
  }
  await page.goto('/fr/guitare/pentatonique/');
  await page.getByRole('link',{name:'English',exact:true}).click();
  await expect(page).toHaveURL(/\/en\/guitar\/pentatonic-scales\/$/);
  await expect(page.locator('.lesson-body .content-section')).toHaveCount(6);
 });
 test('Privacy retains every translation and anchor navigation without JavaScript',async({page})=>{
  await page.goto('/privacy');
  await expect(page.locator('article[lang]')).toHaveCount(14);
  for(const article of await page.locator('article[lang]').all())await expect(article).toBeVisible();
  await page.locator('.home-footer').getByRole('link',{name:'English',exact:true}).click();
  await expect(page).toHaveURL(/\/privacy#en$/);
  await expect(page.locator('#en-title')).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
 });
});

test('Privacy and guides retain the shared responsive shell and logo with separate editorial themes',async({page})=>{
 let expected;
 for(const route of ['/fr/guitare/triades/','/en/about/','/privacy?lang=fr&instrument=ukulele']){
  await page.goto(route);await page.evaluate(()=>document.fonts.ready);
  const shell=await page.locator('.site-header').evaluate(header=>{
   const style=getComputedStyle(header),footer=getComputedStyle(document.querySelector('.site-footer,.home-footer'));
   return {font:style.fontFamily,color:style.color,width:style.width,footerFont:footer.fontFamily,footerWidth:footer.width};
  });
  expect(shell.footerWidth).toBe(shell.width);
  if(expected)expect({font:shell.font,color:shell.color,footerFont:shell.footerFont}).toEqual(expected);else expected={font:shell.font,color:shell.color,footerFont:shell.footerFont};
  if(route.includes('/triades/'))await expect(page.locator('body')).toHaveAttribute('data-family','theory');
  else await expect(page.locator('body')).not.toHaveAttribute('data-family','theory');
  expect(shell.font).toContain('Hero Condensed');
  if(route.includes('/triades/'))await expect(page.locator('.site-header .nav-back')).toBeVisible();
  else await expect(page.locator('.brand svg image')).toHaveAttribute('href',/assets\/home\/product-wordmarks\.webp$/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
 }
 await expect(page.locator('.brand')).toHaveAttribute('aria-label','Ukulele Fretboard Hero');
 await expect(page.locator('article[lang]:visible')).toHaveCount(1);
 await page.locator('.home-footer .language-trigger').click();
 await page.getByRole('menuitemradio',{name:'English',exact:true}).click();
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('#en-title')).toBeVisible();
 await expect(page.locator('.site-header .brand')).toHaveAttribute('href','./?lang=en&instrument=ukulele');
 await page.locator('.home-footer .language-trigger').click();await page.keyboard.press('Escape');
 await expect(page.locator('.home-footer .language-trigger')).toHaveAttribute('aria-expanded','false');
 await page.emulateMedia({media:'print'});
 await expect(page.locator('.site-header')).toBeHidden();await expect(page.locator('.home-footer')).toBeHidden();
 await expect(page.locator('#en-title')).toBeVisible();await expect(page.locator('article[lang]:visible')).toHaveCount(1);
});

test('Localized logo follows the selected instrument, guide and language picker',async({page})=>{
 await page.goto('/?instrument=guitar&lang=ja');await ready(page);
 const logo=page.locator('.hero-logo');
 await expect(logo).toHaveAccessibleName('ギター 指板の英雄');
 await expect(logo.locator('image')).toHaveAttribute('href','/assets/home/product-wordmarks-ja.webp');
 await page.locator('[data-home-instrument="bass-4"]').click();await ready(page);
 await expect(logo).toHaveAccessibleName('ベース 指板の英雄');
 await expect(page).toHaveTitle(/ベース 指板の英雄/);
 await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content','ベース 指板の英雄');
 expect(JSON.parse(await page.locator('#productStructuredData').textContent()).name).toBe('ベース 指板の英雄');
 await expect(logo.locator('svg')).toHaveAttribute('viewBox','900 0 900 550');
 await page.locator('.guide-card').click();
 await expect(page.locator('.site-header .nav-back')).toBeVisible();
 await expect(page.locator('.site-header .brand')).toHaveCount(0);
 await page.locator('.language-trigger').click();
 await page.getByRole('menuitemradio',{name:'Français',exact:true}).click();
 await expect(page.locator('.site-header .nav-back')).toBeVisible();
 await page.locator('.site-header .nav-back').click();await ready(page);
 await expect(logo).toHaveAccessibleName('Bass Fretboard Hero');
 await expect(logo.locator('image')).toHaveAttribute('href','/assets/home/product-wordmarks.webp');
});

test('Missing Arabic artwork shows the localized title and finishes startup',async({page})=>{
 await page.route('**/product-wordmarks-ar.webp',route=>route.abort());
 await page.goto('/?instrument=ukulele&lang=ar');await ready(page);
 const fallback=page.locator('.hero-logo-fallback');
 await expect(fallback).toBeVisible();
 await expect(fallback).toHaveText('يوكوليلي بطل لوحة الأصابع');
 await expect(page.locator('.hero-logo')).toHaveAccessibleName('يوكوليلي بطل لوحة الأصابع');
});

for(const [route,screen,board] of [
 ['/fr/guitare/pentatonique/','pentatonic','featureBoard'],
 ['/en/guitar/triads/','triads','featureBoard'],
 ['/fr/guitare/notes-du-manche/','fretmap',null],
 ['/en/guitar/daily-routine/','routine',null]
])test(`Guide opens its actual exercise: ${route}`,async({page})=>{
 await page.goto(route);await page.locator('[data-exercise-link]').click();
 await expect(page.locator('body')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#startupLoader')).toBeHidden();
 await expect(page.locator('body')).toHaveAttribute('data-screen',screen);
 await expect(page.locator(`#${board||screen}`)).toBeVisible();
 await expect(page.locator('body')).toHaveAttribute('data-access','demo');
 if(board)await visibleDrawing(page,'#featureFretboard',{strings:6});
 if(screen==='fretmap')await visibleDrawing(page,'#mapFretboard',{strings:6});
 if(screen==='routine'){
  const heading=page.locator('#routineHeadingTitle');
  await expect(heading).toBeVisible();
  await expect(heading).toHaveText('A minor');
  await visibleDrawing(page,'#routineBoard',{strings:6});
 }
 await page.locator(`#${board||screen} [data-go="home"]`).click();await expect(page.locator('#home')).toBeVisible();
});

test('Unrecognized entry routes fall back to home and never bypass free access',async({page})=>{
 await page.goto('/?instrument=guitar&lang=en&screen=%23resultModal&mode=anything&unlocked=true');
 await expect(page.locator('body')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#home')).toBeVisible();
 await expect(page.locator('body')).toHaveAttribute('data-access','demo');
 await page.goto('/?instrument=guitar&lang=en&screen=learn&mode=anything');
 await expect(page.locator('body')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#featureBoard')).toBeVisible();
 await expect(page.locator('body')).toHaveAttribute('data-screen','pentatonic');
});

test('Guide retains the shared footer dialog without a promotional hero button',async({page})=>{
 await page.goto('/?lang=fr&instrument=guitar');await ready(page);
 const footerStyle=()=>page.locator('.home-footer button.home-footer-link:not(.language-trigger)').evaluate(node=>{
  const s=getComputedStyle(node);return {font:s.font,color:s.color,padding:s.padding,border:s.border,background:s.backgroundColor};
 });
 const homeStyle=await footerStyle();
 await page.goto('/fr/guitare/pentatonique/');
 await expect(page.locator('.site-header .language-picker,.site-header details')).toHaveCount(0);
 await expect(page.locator('.home-footer .language-trigger')).toBeVisible();
 await expect.poll(footerStyle).toEqual(homeStyle);
 const title=await page.title(),canonical=await page.locator('link[rel="canonical"]').getAttribute('href');
 await expect(page.locator('[data-get-app],.byline,.page-aside')).toHaveCount(0);
 for(const trigger of [page.locator('.home-footer button.home-footer-link:not(.language-trigger)')]){
  await trigger.click();await expect(page.locator('.premium-dialog')).toBeVisible();
  await expect(page.locator('.premium-overlay')).toHaveCount(1);await expect(page).toHaveURL(/\/fr\/guitare\/pentatonique\/$/);
  await expect(page.locator('.premium-skills li')).toHaveCount(10);
  await expect(page.locator('.premium-stores a')).toHaveAttribute('href',/id=com.guitar.fretboardhero/);
  await page.locator('.premium-dialog .ui-modal-close').click();await expect(page.locator('.premium-overlay')).toBeHidden();await expect(trigger).toBeFocused();
 }
 expect(await page.title()).toBe(title);expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(canonical);
 await page.locator('.home-footer .language-trigger').click();await page.getByRole('menuitemradio',{name:'English',exact:true}).click();
 await expect(page).toHaveURL(/\/en\/guitar\/pentatonic-scales\/$/);await expect(page.locator('.home-footer .language-trigger')).toContainText('English');
 await expect(page.locator('html')).toHaveAttribute('lang','en');
});

for(const [locale,label] of [['ar','العربية'],['bn','বাংলা'],['ru','Русский'],['hi','हिन्दी'],['ja','日本語'],['ko','한국어'],['zh-CN','简体中文'],['es','Español'],['de','Deutsch'],['it','Italiano'],['id','Bahasa Indonesia'],['pt-BR','Português (Brasil)']])test(`Translated lessons and chord selection retain instrument and language: ${locale}`,async({page})=>{
 await page.goto(`/?instrument=ukulele&lang=${locale}`);await ready(page);
 await expect(page.locator('.guide-card')).toHaveAttribute('href',`/${locale}/ukulele/`);
 await page.locator('.guide-card').click();
 await page.locator(`.related-pages a[href="/${locale}/ukulele/chords/"]`).click();
 await expect(page.locator('html')).toHaveAttribute('lang',locale);
 await expect(page.locator('.site-header .nav-back')).toBeVisible();
 await expect(page.locator('.site-header .brand')).toHaveCount(0);
 await expect(page.locator('[data-chord-root]')).toHaveCount(12);
 await page.locator('[data-chord-root="1"]').click();
 const sharpC={ar:'دو♯',bn:'সি♯',ru:'До♯',hi:'सी♯',ja:'ド♯',ko:'도♯','zh-CN':'C♯',es:'Do♯',de:'C♯',it:'Do♯',id:'Do♯','pt-BR':'Dó♯'};
 await expect(page.locator('[data-chord-family="m7"] h2')).toContainText(sharpC[locale]+'m7');
 await expect(page.locator('[data-chord-family]')).toHaveCount(12);
 await expect(page.locator('[data-chord-family="m7"] figure')).toHaveCount(2);
 await expect(page.locator('.home-footer .language-trigger')).toContainText(label);
 await expect(page.locator('.home-footer a[href*="privacy"]')).toHaveAttribute('href',new RegExp(`lang=${locale}&instrument=ukulele`));
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.locator('.home-footer .language-trigger').click();await page.getByRole('menuitemradio',{name:'Français',exact:true}).click();
 await expect(page).toHaveURL(/\/fr\/ukulele\/accords\/\?root=1$/);
 await expect(page.locator('[data-chord-family="m7"] h2')).toContainText('Do♯m7');
});

test('Root selection shows every chord family, preserves links and has no outer border',async({page},testInfo)=>{
 await page.goto('/en/guitar/chords/?root=9&quality=major');
 await expect(page).toHaveURL(/\/en\/guitar\/chords\/\?root=9$/);
 await expect(page.locator('#chord-quality')).toHaveCount(0);
 await expect(page.locator('[data-chord-family]')).toHaveCount(12);
 await expect(page.locator('[data-chord-family] h2')).toHaveText([
  'A · Major','Am · Minor','A7 · Dominant 7th','Am7 · Minor 7th','Amaj7 · Major 7th','A6 · Major 6th',
  'Am6 · Minor 6th','Asus2 · Suspended 2nd','Asus4 · Suspended 4th','Adim · Diminished','Aaug · Augmented','Aadd9 · Added 9th'
 ]);
 for(const selector of ['.chord-explorer','.root-picker']){
  expect(await page.locator(selector).evaluate(node=>{
   const style=getComputedStyle(node);return ['Top','Right','Bottom','Left'].every(side=>style['border'+side+'Width']==='0px');
  })).toBe(true);
 }
 await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,document.querySelector('.root-picker').getBoundingClientRect().top+scrollY-24)});
 await page.screenshot({path:testInfo.outputPath('chords-all-families.png')});
 await page.goto('/fr/guitare/accords/');
 const major=page.locator('[data-chord-family="major"]');
 await expect(major.locator('figure')).toHaveCount(4);
 await expect(major.locator('.fret-code')).toHaveText(['3 · 2 · 0 · 0 · 0 · 3','3 · 2 · 0 · 0 · 3 · 3','3 · 5 · 5 · 4 · 3 · 3','× · 10 · 12 · 12 · 12 · 10']);
 await page.locator('[data-chord-root="10"]').focus();await page.keyboard.press('Enter');
 await expect(page.locator('[data-chord-root="10"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#chord-summary')).toContainText('Si♭');
 await expect(page.locator('[data-chord-family="dim"] h2')).toContainText('Si♭dim');
 await page.reload();await expect(page.locator('[data-chord-family="dim"] h2')).toContainText('Si♭dim');
 await expect(page.locator('nav a[href*="/basse/"]')).toHaveCount(0);
 await page.locator('.site-header .nav-back').click();await ready(page);
 await page.locator('[data-home-instrument="bass-4"]').click();
 await expect(page.locator('.guide-card')).toHaveAttribute('href','/fr/basse/');
 await page.locator('.guide-card').click();
 await page.locator('.related-pages a[href="/fr/basse/accords/"]').click();
 await expect(page.locator('.site-header .nav-back')).toBeVisible();
 await page.goto('/fr/basse/accords/?root=10');
 await expect(page).toHaveURL(/\/fr\/basse\/accords\/\?root=10$/);
 await expect(page.locator('.site-header .nav-back')).toBeVisible();
 await expect(page.locator('[data-chord-family]')).toHaveCount(12);
 await expect(page.locator('#chord-positions .neck-diagram')).toHaveCount(24);
 await expect(page.locator('[data-chord-family="dim"] h2')).toContainText('Si♭dim');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

for(const [instrument,frSlug,strings]of [['guitar','guitare',6],['bass','basse',4],['ukulele','ukulele',4]])test(`Tablature lessons are readable in all supported languages: ${instrument}`,async({page},testInfo)=>{
 for(const locale of ['en','fr','es','de','it','pt-BR','hi','id','ja','ko','zh-CN','ar','bn','ru']){
  const route=locale==='fr'?`/fr/${frSlug}/lire-les-tablatures/`:`/${locale}/${instrument}/reading-tablature/`;
  await page.goto(route);await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('html')).toHaveAttribute('lang',locale);
  await expect(page.locator('.tab-diagram')).toHaveCount(2);
  await expect(page.locator('.orientation-diagram')).toHaveCount(3);
  for(const diagram of await page.locator('.orientation-diagram').all()){
   await expect(diagram.locator('[data-string]')).toHaveCount(strings);
   await expect(diagram.locator('[data-fret]')).toHaveCount(3);
   await expect(diagram.locator('svg,img')).toHaveCount(0);
  }
  await expect(page.locator('.tab-diagram').first().locator('.tab-string')).toHaveCount(strings);
  await expect(page.locator('.symbol-table tbody tr')).toHaveCount(10);
  await expect(page.locator('.lesson-sources')).toHaveCount(0);
  await expect(page.locator('.home-footer .language-trigger')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  const svg=await page.locator('.tab-diagram').first().boundingBox();expect(svg.width).toBeGreaterThan(240);
  await page.locator('.tab-transcript summary').click();await expect(page.locator('.tab-transcript>ol')).toBeVisible();
  if(locale==='fr'||(instrument==='bass'&&locale==='hi')||(instrument==='ukulele'&&locale==='ja')){
   await page.screenshot({path:testInfo.outputPath(`guide-${instrument}-${locale}.png`),fullPage:true});
   await page.locator('.tab-orientation').screenshot({path:testInfo.outputPath(`orientation-${instrument}-${locale}.png`)});
  }
 }
});

test('Privacy shares guide footer language and download controls',async({page},testInfo)=>{
 await page.goto('/privacy?lang=hi&instrument=bass-4');
 await expect(page.locator('.site-header .language-picker,.site-header details')).toHaveCount(0);
 await expect(page.locator('.home-footer .language-trigger')).toContainText('हिन्दी');
 await expect(page.locator('.home-footer a[href*="privacy"]')).toHaveAttribute('href',/lang=hi&instrument=bass-4/);
 await expect(page.locator('.home-footer a[href^="mailto:"]')).not.toHaveText('Nous contacter');
 await page.locator('.home-footer button.home-footer-link:not(.language-trigger)').click();
 await expect(page.locator('.premium-dialog')).toBeVisible();
 await expect(page.locator('.premium-stores a')).toHaveAttribute('href',/id=com.bass.fretboardhero/);
 await page.locator('.premium-dialog .ui-modal-close').click();
 await page.locator('.home-footer .language-trigger').click();
 await page.getByRole('menuitemradio',{name:'日本語',exact:true}).click();
 await expect(page).toHaveURL(/privacy\?lang=ja&instrument=bass-4$/);
 await expect(page.locator('article[lang]:visible')).toHaveCount(1);
 await expect(page.locator('article[lang="ja"]')).toBeVisible();
 await expect(page.locator('.home-footer .language-trigger')).toContainText('日本語');
 await expect(page.locator('.home-footer a[href*="privacy"]')).toHaveAttribute('href',/lang=ja&instrument=bass-4/);
 await expect(page.locator('.brand')).toHaveAccessibleName('ベース 指板の英雄');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.locator('.home-footer').screenshot({path:testInfo.outputPath('privacy-footer-ja.png')});
});

for (const [lang, name] of [['ar','العربية'],['bn','বাংলা'],['ru','Русский']]) {
 test(`Localized practice, tabs and privacy stay in ${lang}`, async ({page}) => {
  const messages = require(`../../web/locales/${lang}.json`);
  await page.goto('/?lang=en&instrument=bass-4');
  await ready(page);
  await page.locator('.language-trigger').click();
  await page.getByRole('menuitemradio', {name, exact:true}).click();
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('lang',lang);
  await expect(page.locator('html')).toHaveAttribute('dir',lang === 'ar' ? 'rtl' : 'ltr');
  await expect(page.locator('#homeTrainingLabel')).toHaveText(messages.Training);
  await page.locator('.guide-card').click();
  await page.locator(`.related-pages a[href="/${lang}/bass/reading-tablature/"]`).click();
  await expect(page.locator('.tab-diagram')).toHaveCount(2);
  if (lang === 'ar') await expect(page.locator('.tab-diagram').first()).toHaveCSS('direction','ltr');
  const link = page.locator('.home-footer a[href*="privacy"]');
  await page.goto(await link.getAttribute('href').then(href=>new URL(href).pathname+new URL(href).search));
  await expect(page.locator('article[lang]:visible h1')).toHaveText(messages['Privacy policy']);
  await expect(page.locator('html')).toHaveAttribute('data-instrument','bass-4');
 });
}

for(const platform of ['web','android','ios'])test(`Japanese editorial notes and practice links retain the instrument and locale (${platform})`,async({page,context})=>{
 if(platform!=='web')await installStore(page,{platform,owned:false});
 const route='/ja/bass/major-pentatonic/'+(platform==='web'?'':'index.html');
 await page.goto(route);
 await expect(page.locator('.theory-note-sequence')).toContainText('ラ');
 await expect(page.locator('.theory-note-sequence')).toContainText('ド♯');
 await expect(page.locator('.neck-diagram svg text').first()).toBeVisible();
 const origin=new URL(page.url()).origin;
 await page.locator('[data-exercise-link]').click();
 // The article links directly to the training screen, not the home page.
 await expect(page.locator('body')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#startupLoader')).toBeHidden();
 await expect(page.locator('body')).toHaveAttribute('data-screen','pentatonic');
 await expect(page.locator('#featureBoard')).toBeVisible();
 await expect(page.locator('#home')).toBeHidden();
 await expect(page.locator('#rootControls button[data-root="A"]')).toHaveClass(/\bactive\b/);
 await expect(page.locator('#qualityControls button[data-quality="major"]')).toHaveClass(/\bactive\b/);
 await visibleDrawing(page,'#featureFretboard',{strings:4});
 await expect(page.locator('html')).toHaveAttribute('data-instrument','bass-4');
 await expect(page.locator('html')).toHaveAttribute('lang','ja');
 expect(new URL(page.url()).origin).toBe(origin);
 expect(context.pages()).toHaveLength(1);
});

test('Theory retains the menu and a clickable breadcrumb on all viewport sizes',async({page})=>{
 await page.goto('/fr/guitare/triades/');
 const menu=page.locator('.page-nav'),trail=page.locator('.theory-breadcrumb');
 await expect(page.locator('.site-header.topbar .section-heading strong')).toHaveText('Théorie musicale');
 await expect(menu).toHaveCSS('flex-wrap','nowrap');
 await expect(menu).toHaveCSS('overflow-x','auto');
 await expect(menu.getByRole('link')).toHaveCount(7);
 await expect(menu.locator('[aria-current="location"]')).toHaveText('Harmonie');
 await expect(trail.getByRole('link')).toHaveCount(2);
 await expect(trail.getByRole('link',{name:'Théorie musicale'})).toHaveAttribute('href','/fr/guitare/');
 await expect(trail.getByRole('link',{name:'Harmonie'})).toHaveAttribute('href','/fr/guitare/#theory-harmony');
 await expect(trail.locator('[aria-current="page"]')).toHaveText('Triades');
 for(const localePath of ['/fr/guitare/triades/','/ar/guitar/major-scale/','/ja/guitar/major-pentatonic/']){
  await page.goto(localePath);
  await expect(menu.getByRole('link')).toHaveCount(7);
  await expect(trail.locator('[aria-current="page"]')).toBeVisible();
  expect(await page.evaluate(()=>[...document.querySelectorAll('.page-nav,.theory-breadcrumb li')].every(node=>{
   const rect=node.getBoundingClientRect();return rect.left>=-1&&rect.right<=innerWidth+1;
  }))).toBe(true);
 }
 await page.goto('/fr/guitare/triades/');
 await trail.getByRole('link',{name:'Harmonie'}).click();
 await expect(page).toHaveURL(/\/fr\/guitare\/#theory-harmony$/);
 await expect(trail).toHaveCount(0);
 await expect(menu.getByRole('link')).toHaveCount(7);
 await page.locator('#theory-harmony a[href="/fr/guitare/triades/"]').click();
 await menu.getByRole('link',{name:'Gammes'}).click();
 await expect(page).toHaveURL(/\/fr\/guitare\/#theory-scales$/);
 await page.locator('#theory-scales a[href="/fr/guitare/gamme-majeure/"]').click();
 await expect(trail.locator('[aria-current="page"]')).toBeVisible();
 await trail.getByRole('link',{name:'Théorie musicale'}).click();
 await expect(page).toHaveURL(/\/fr\/guitare\/$/);
 await expect(trail).toHaveCount(0);
});

test('Theory uses the full responsive layout, family icons and one shared footer',async({page},testInfo)=>{
 await page.goto('/fr/guitare/');await page.evaluate(()=>document.fonts.ready);
 const categories=page.locator('.theory-category');
 await expect(categories).toHaveCount(6);
 for(const category of await categories.all()){
  await expect(category.locator('h2 .theory-icon')).toBeVisible();
  await expect(category.locator('.theory-card .theory-icon').first()).toBeVisible();
  expect(await category.getAttribute('data-family')).toMatch(/^(theory|fretboard|training)$/);
 }
 await page.goto('/ja/guitar/major-pentatonic/');await page.evaluate(()=>document.fonts.ready);
 await expect(page.locator('footer')).toHaveCount(1);
 await expect(page.locator('footer.home-footer')).toBeVisible();
 const sizes=await page.evaluate(()=>({viewport:innerWidth,main:document.querySelector('main').getBoundingClientRect().width,article:document.querySelector('.lesson-body').getBoundingClientRect().width,scroll:document.documentElement.scrollWidth}));
 expect(sizes.scroll).toBeLessThanOrEqual(sizes.viewport+1);
 expect(sizes.main).toBeGreaterThanOrEqual(Math.min(sizes.viewport-80,1500));
 expect(sizes.article).toBeGreaterThanOrEqual(sizes.main-2);
 if(sizes.viewport>=1100)await expect(page.locator('.theory-toc')).toHaveCSS('position','sticky');
 await page.screenshot({path:testInfo.outputPath('theory-responsive-'+sizes.viewport+'.png'),fullPage:true});
});
