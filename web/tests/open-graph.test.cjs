const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('web/index.html','utf8');
const meta=name=>new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)"`).exec(html)?.[1];
const imageUrl=key=>`https://fretboard-hero.com/assets/instruments/${key}/og.jpg${new URL(meta('og:image')).search}`;

test('Initial share metadata uses the existing lightweight JPEG artwork',()=>{
 assert.equal(meta('og:image'),imageUrl('guitar'));assert.equal(meta('twitter:image'),meta('og:image'));
 assert.equal(meta('og:image:type'),'image/jpeg');assert.equal(meta('og:image:width'),'1024');assert.equal(meta('og:image:height'),'500');
 for(const key of ['guitar','bass','ukulele']){
  const image=fs.readFileSync(`web/assets/instruments/${key}/og.jpg`);
  assert.equal(image.readUInt16BE(0),0xffd8);assert.equal(image.readUInt16BE(image.length-2),0xffd9);
  assert.ok(image.length<300000,`${key}: keep social previews below our 300 KB budget`);
 }
});

async function worker(source){
 class Rewriter {
  constructor(){this.handlers=[]}
  on(selector,handler){this.handlers.push([selector,handler]);return this}
  transform(response){
   // Exercise the worker's actual element handlers without a Cloudflare runtime.
   const attributes=new Map();
   for(const [selector,handler] of this.handlers)for(const part of selector.split(', ')){
    const values={};handler.element({setAttribute:(name,value)=>values[name]=value,setInnerContent:value=>values.textContent=value,append:markup=>values.appended=markup});attributes.set(part,values);
   }
   return {response,attributes};
  }
 }
 source=source.replace(/^import .*;\r?\n/gm,'').replace('export default','globalThis.worker =');
 const routes=await import('../core/routes.js');
 const seo=await import('../core/route-seo.js');
 const {routeLocales, menuLabels}=await import('../core/route-locales.js');
 const {homeFeature}=await import('../core/feature-menu.js');
 const c=vm.createContext({URL,Request,Response,...routes,...seo,routeLocales,menuLabels,homeFeature,guideRoutes:require('../core/guide-routes.js'),wordmarks:require('../core/product-wordmarks.js'),HTMLRewriter:Rewriter});vm.runInContext(source,c);return c.worker;
}
for(const [format,newline] of [['LF','\n'],['CRLF','\r\n']])test(`Worker supplies instrument JPEG metadata before client JavaScript, including shared query URLs (${format})`,async()=>{
 const source=fs.readFileSync('worker.js','utf8').replace(/\r?\n/g,newline);
 const app=await worker(source),response=new Response(html,{headers:{'content-type':'text/html'}});
 for(const pathname of ['/','/index.html'])for(const [instrument,key] of [['guitar','guitar'],['bass-4','bass'],['ukulele','ukulele'],['unknown','guitar']]){
  const {attributes}=await app.fetch(new Request(`https://fretboard-hero.com${pathname}?instrument=${instrument}&lang=fr`),{ASSETS:{fetch:async()=>response}});
  for(const selector of ['meta[property="og:image"]','meta[name="twitter:image"]'])assert.equal(attributes.get(selector).content,imageUrl(key));
  assert.equal(attributes.get('meta[property="og:image:type"]').content,'image/jpeg');
  assert.equal(attributes.get('meta[property="og:image:width"]').content,'1024');assert.equal(attributes.get('meta[property="og:image:height"]').content,'500');
  const structured=JSON.parse(attributes.get('#productStructuredData').textContent);
  assert.equal(structured['@type'],'WebApplication');
  assert.equal(structured.url,attributes.get('link[rel="canonical"]').href);
  assert.equal(structured.image,imageUrl(key));
  assert.equal(structured.inLanguage,'fr');
  assert.equal(structured.description,require('../locales/fr.json')['Learn notes, scales, triads and chords. Build a daily routine and test your fretboard knowledge.']);
  assert.equal(structured.name,attributes.get('#home .hero-name').textContent);
 }
 const image=new Response('image',{headers:{'content-type':'image/jpeg'}});
 assert.equal(await app.fetch(new Request(imageUrl('bass')),{ASSETS:{fetch:async()=>image}}),image,'image responses pass through unchanged');
});
test('All client product profiles preserve the server JPEG URL, MIME type and dimensions',()=>{
 for(const key of ['guitar','bass','ukulele']){
  const nodes=new Map(),get=selector=>{if(!nodes.has(selector))nodes.set(selector,{setAttribute(name,value){this[name]=String(value)}});return nodes.get(selector)};
  const c=vm.createContext({URL,location:{href:'https://fretboard-hero.com/'},document:{querySelector:get}});c.window=c;
  for(const path of [`web/products/${key}-fretboard-hero.js`,'web/core/product-shell.js'])vm.runInContext(fs.readFileSync(path,'utf8'),c);
  c.ProductShell.apply(c.FRETBOARD_PRODUCTS[key],{});
  assert.equal(get('meta[property="og:image"]').content,imageUrl(key));assert.equal(get('meta[name="twitter:image"]').content,imageUrl(key));
  assert.equal(get('meta[property="og:image:type"]').content,'image/jpeg');assert.equal(get('meta[property="og:image:width"]').content,'1024');assert.equal(get('meta[property="og:image:height"]').content,'500');
 }
});

test('Worker serves every deep link from the app shell with route-specific canonical metadata',async()=>{
 const {screensForInstrument,routeURL}=await import('../core/routes.js');
 const app=await worker(fs.readFileSync('worker.js','utf8'));
 const response=new Response(html,{headers:{'content-type':'text/html'}});
 for(const instrument of ['guitar','bass-4','ukulele'])for(const screen of screensForInstrument(instrument)){
  const canonical=routeURL(screen,'https://fretboard-hero.com/',instrument);
  for(const suffix of ['', '/']){
   let requested;
   const result=await app.fetch(new Request(canonical.href+suffix+'?instrument=wrong'),{ASSETS:{fetch:async request=>{requested=new URL(request.url);return response}}});
   assert.equal(requested.pathname,'/');
   assert.equal(result.attributes.get('link[rel="canonical"]').href,canonical.href);
   const {routeLocales}=await import('../core/route-locales.js');
   assert.ok(result.attributes.get('title').textContent.startsWith(routeLocales.en[screen][0]));
   assert.ok(result.attributes.get('meta[name="description"]').content.includes(routeLocales.en[screen][1]));
  }
 }
 const missing=new Response('Not found',{status:404});
 assert.equal(await app.fetch(new Request('https://fretboard-hero.com/practice/unknown'),{ASSETS:{fetch:async()=>missing}}),missing);
});

test('Every published interactive variant agrees with the sitemap before JavaScript', async () => {
 const {screensForInstrument,routeURL} = await import('../core/routes.js');
 const {languages, instruments} = require('../core/guide-routes.js');
 const app = await worker(fs.readFileSync('worker.js', 'utf8'));
 const xml = fs.readFileSync('web/sitemap.xml', 'utf8').replaceAll('&amp;', '&');
 const entries = new Map([...xml.matchAll(/<url><loc>([^<]+)<\/loc>(.*?)<\/url>/g)].map(([,url,body]) => [url,body]));
 const response = new Response(html, {headers:{'content-type':'text/html'}});
 const assets = {ASSETS:{fetch:async () => response}};
 for (const instrument of instruments) for (const screen of ['home',...screensForInstrument(instrument)]) {
  const group = new Map();
  for (const lang of [...languages, 'x-default']) {
   const url = routeURL(screen, 'https://fretboard-hero.com', instrument);
   if (lang !== 'x-default') url.searchParams.set('lang',lang);
   group.set(lang,url.href);
  }
  for (const [lang,url] of group) {
   const {attributes} = await app.fetch(new Request(url), assets);
   const head = attributes.get('head').appended.replaceAll('&amp;', '&');
   const entry = entries.get(url);
   assert.ok(entry, url);
   for (const [other,href] of group) {
    const alternate = `hreflang="${other}" href="${href}"`;
    assert.ok(head.includes(alternate),url+' HTML '+other);
    assert.ok(entry.includes(alternate),url+' sitemap '+other);
   }
   assert.equal(attributes.get('link[rel="canonical"]').href, url);
   assert.equal(attributes.get('meta[property="og:url"]').content,url);
   assert.equal(attributes.get('html').lang,lang==='x-default'?'en':lang);
   assert.equal(attributes.get('html').dir,lang==='ar'?'rtl':'ltr');
   const data = JSON.parse(attributes.get('#productStructuredData').textContent);
   const instrumentName = {guitar:'Guitar','bass-4':'Bass',ukulele:'Ukulele'}[instrument];
   const brand = require('../core/product-wordmarks.js').get(lang, instrumentName).name;
   assert.equal(data.name, brand);
   assert.equal(attributes.get('meta[property="og:site_name"]').content, brand);
   assert.ok(attributes.get('title').textContent.includes(brand));
   assert.equal(data.url, url);
   assert.equal(data.inLanguage, attributes.get('html').lang);
   assert.equal(data.description, attributes.get('meta[name="description"]').content);
  }
 }
 for (const [old,path] of [['/?lang=pt_BR&screen=quiz','/guitar/quiz?lang=pt_BR'],['/practice/learn?mode=chord&lang=fr','/guitar/caged?lang=fr'],['/tuner?instrument=bass-4','/bass/tuner']]) {
  const response=await app.fetch(new Request('https://fretboard-hero.com'+old),assets);
  assert.equal(response.status,301);
  assert.equal(response.headers.get('location'),'https://fretboard-hero.com'+path);
 }
});

test('Server-rendered home menus link each translated card to its instrument before JavaScript', async () => {
 const app = await worker(fs.readFileSync('worker.js','utf8'));
 const {languages,instruments,route:lessonURL} = require('../core/guide-routes.js');
 const {routeURL} = await import('../core/routes.js');
 const {routeLocales} = await import('../core/route-locales.js');
 const {homeFeature} = await import('../core/feature-menu.js');
 const slots = Array.from(html.matchAll(/<a [^>]*data-feature-slot="([^"]+)"/g), m => m[1]);
 assert.equal(slots.length,11);
 const assets = {ASSETS:{fetch: async () => new Response(html,{headers:{'content-type':'text/html'}})}};
 for (const instrument of instruments) for (const lang of languages) {
  const url = routeURL('home','https://fretboard-hero.com',instrument);
  url.searchParams.set('lang',lang);
  const {attributes} = await app.fetch(new Request(url),assets);
  const catalog = require('../locales/'+lang+'.json');
  for (const [id,label] of [['homeFretboardLabel','Fretboard'],['homeTrainingLabel','Training'],['homeToolsLabel','Tools'],['homeTheoryLabel','Music theory']]) {
   assert.equal(attributes.get('#'+id).textContent,catalog[label]);
  }
  for (const slot of slots) {
   const {screen,label,icon} = homeFeature(slot,instrument);
   const selector = `#home a[data-feature-slot="${slot}"]`;
   const link = attributes.get(selector);
   const page = slot === 'fundamentals';
   const target = page ? new URL(lessonURL(lang,instrument),url) : routeURL(screen,url,instrument);
   assert.equal(new URL(link.href,url).href,target.href);
   if (!page && slot !== 'tuner') assert.equal(link['data-go'],screen);
   assert.equal(attributes.get(selector+' img').src,icon);
   assert.equal(attributes.get(selector+' strong').textContent,catalog[label]);
   assert.equal(attributes.get(selector+' small').textContent,page ? catalog['Explanations, diagrams and tips'] : routeLocales[lang][screen][1]);
  }
 }
});
