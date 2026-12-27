import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {languages as legacy} from './seo/content.mjs';
import {copy,lessonCopy} from './lessons/translations.mjs';
import {lessonBody} from './lessons/render.mjs';
import {editorialTopics} from './lessons/editorial-topics.mjs';
import {editorialLocales,editorialLesson,editorialRoute,editorialScreen,renderEditorialBody,renderEditorialLibrary,renderEditorialRelated,renderTheoryNavigation,renderTheoryRelated,theoryTheme,theoryIcon} from './lessons/editorial-render.mjs';
import wordmarks from '../web/core/product-wordmarks.js';
import {escape,renderPage,renderSection,renderRelated} from './pages/components.mjs';
import {routeURL,screensForInstrument} from '../web/core/routes.js';
import {appAlternates,ogLocales} from '../web/core/route-seo.js';
import {tunings} from './lessons/tablature.mjs';
import {renderPrivacy} from './pages/privacy.mjs';
import {documentStyles,documentScripts,renderDocumentFooter} from './pages/document-shell.mjs';
const require=createRequire(import.meta.url),routes=require('../web/core/guide-routes.js');
const root=fileURLToPath(new URL('../',import.meta.url)),origin='https://fretboard-hero.com',publicPagesModified='2026-12-05';
const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const productContext={window:{}};
for(const key of ['guitar','bass','ukulele'])vm.runInNewContext(readFileSync(new URL(`../web/products/${key}-fretboard-hero.js`,import.meta.url),'utf8'),productContext);
const products=productContext.window.FRETBOARD_PRODUCTS;
const family=instrument=>instrument==='bass-4'?'bass':instrument;
function exerciseScreen(instrument, topic) {
 return {notes:'fretmap',penta:'pentatonic',triads:instrument==='bass-4'?'arpeggios':'triads',
  chords:instrument==='guitar'?'caged':'chords',routine:'routine',rhythm:'rhythm',arpeggios:'arpeggios'}[topic] || 'home';
}
function exercise(locale, instrument, topic, screen=exerciseScreen(instrument,topic)) {
 if(screen==='home')return '/?'+new URLSearchParams({instrument,lang:locale});
 const url=routeURL(screen,origin,instrument);
 url.searchParams.set('lang',locale);
 return url.pathname+url.search;
}
function documentAlternates(locales,routeFor){
 const links=locales.map(lang=>({lang,href:origin+routeFor(lang)}));
 return [...links,{lang:'x-default',href:origin+routeFor('en')}];
}
function render(locale,instrument,topic,aboutPage,editorialEnabled=false){
 const catalog=require(`../web/locales/${locale}.json`);
 const text=lessonCopy(locale),isAbout=!!aboutPage,index=routes.instruments.indexOf(instrument),name=text.instruments[index];
 const editorial=!isAbout&&editorialEnabled?editorialLesson(locale,topic,text.notation):null;
 const library=!isAbout&&editorialEnabled&&topic==='home'&&editorialLocales.includes(locale);
 const routeFor=lang=>editorial?editorialRoute(lang,instrument,topic):routes.route(lang,instrument,topic);
 const route=isAbout?legacy[locale].about:routeFor(locale),url=origin+route;
 const topicLabel=editorial?.title||(topic==='home'?(library?catalog['Music theory']:catalog.Fundamentals):text.nav[routes.topics.indexOf(topic)]);
 const title=isAbout?aboutPage.title:`${topicLabel} · ${name}`;
 const heading=isAbout?aboutPage.heading:library?catalog['Music theory']:editorial?.title||text[topic][0],intro=isAbout?aboutPage.intro:editorial?.definition||text[topic][1];
 const tuning=tunings[instrument].labels.slice().reverse().map(note=>text.notation[note]).join('–');
 let summary=intro;
 if(topic==='chords'&&instrument==='bass-4')summary=text.bass[0];
 if(topic==='chords'&&instrument==='ukulele')summary=text.uke;
 if(topic==='routine'&&instrument==='bass-4')summary=text.bass[2];
 const description=isAbout?intro:`${name} (${tuning}) · ${summary}`;
 const pageLanguages=(isAbout?Object.keys(legacy):editorial?editorialLocales:routes.languages).map(lang=>({locale:lang,label:copy[lang].label,href:isAbout?legacy[lang].about:routeFor(lang)}));
 const product=products[family(instrument)],brand={...wordmarks.get(locale,product.branding.instrumentName),viewport:product.assets.heroLogoViewport};
 const pageTitle=title+' | '+brand.name;
 const screen=editorial?editorialScreen(editorial,instrument):exerciseScreen(instrument,topic);
 let appURL=exercise(locale,instrument,topic,screen);
 if(editorial?.diagram&&['pentatonic','triads','arpeggios','chords','caged','fretmap'].includes(screen)){
  const target=new URL(appURL,origin),key=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][editorial.diagram.root];
  target.searchParams.set('key',key);
  if(screen!=='fretmap')target.searchParams.set('quality',editorial.diagram.offsets.includes(4)&&!editorial.diagram.offsets.includes(3)?'major':'minor');
  appURL=target.pathname+target.search;
 }
 const home={href:exercise(locale,instrument,'home'),label:text.ui.back};
 const image=origin+`/assets/instruments/${family(instrument)}/og.jpg`;
 const graph={'@context':'https://schema.org','@graph':[
  {'@type':isAbout?'AboutPage':library?'CollectionPage':topic==='home'?'WebPage':editorial?['Article','LearningResource']:'LearningResource','@id':url+'#page',url,name:title,headline:heading,description,inLanguage:locale,dateModified:editorial||library?'2026-12-12':publicPagesModified,image,...(!isAbout&&topic!=='home'?{learningResourceType:'lesson'}:{}),isAccessibleForFree:true},
  {'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:brand.name,item:origin+home.href},{'@type':'ListItem',position:2,name:isAbout?aboutPage.label:catalog.Fundamentals+' · '+name,item:isAbout?url:origin+routes.route(locale,instrument)},...(!isAbout&&topic!=='home'?[{'@type':'ListItem',position:3,name:title,item:url}]:[])]}
 ]};
 const head=`<title>${escape(pageTitle)}</title>
<meta name="description" content="${escape(description)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${url}">
${pageLanguages.map(lang=>`<link rel="alternate" hreflang="${lang.locale}" href="${origin+lang.href}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${origin+pageLanguages.find(l=>l.locale==='en').href}">
<meta property="og:type" content="${topic==='home'?'website':'article'}">
<meta property="og:site_name" content="${escape(brand.name)}">
<meta property="og:title" content="${escape(pageTitle)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="${ogLocales[locale]}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1024"><meta property="og:image:height" content="500">
<meta property="og:image:alt" content="${escape(brand.name)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escape(pageTitle)}">
<meta name="twitter:image:alt" content="${escape(brand.name)}">
<meta name="twitter:description" content="${escape(description)}"><meta name="twitter:image" content="${image}">
<link rel="icon" href="/assets/instruments/${family(instrument)}/favicon.ico">
<script type="application/ld+json">${json(graph)}</script>`;
 const relatedPages=routes.topics.filter(t=>t!=='home'&&t!==topic).map(t=>({topic:t,label:text.nav[routes.topics.indexOf(t)],description:text[t][1],href:routes.route(locale,instrument,t)}));
 const related=editorial?renderEditorialRelated(locale,instrument,editorial,text):library?renderEditorialLibrary(locale,instrument,text):editorialEnabled&&!isAbout?renderTheoryRelated(text.ui.choose,relatedPages,instrument):renderRelated(text.ui.choose,relatedPages);
 const extraTraining = topic==='routine' ? 'rhythm' : (topic==='triads' && instrument==='ukulele' ? 'arpeggios' : null);
 const relatedTrainer = extraTraining ? `<a class="button" data-app-screen="${extraTraining}" href="${escape(exercise(locale,instrument,extraTraining))}">${escape(catalog[extraTraining==='rhythm'?'Rhythm':'Arpeggios'])}</a>` : '';
 const body=library?`<section class="page-hero theory-library-hero"><p class="eyebrow">${escape(name)}</p><h1>${escape(heading)}</h1><p class="page-intro">${escape(intro)}</p><a class="button ui-primary" href="#theory-catalogue">${escape(text.ui.choose)} <span aria-hidden="true">↓</span></a></section>${related}`:`<section class="page-hero"><p class="eyebrow">${escape(isAbout?aboutPage.label:topicLabel)}</p><h1>${escape(heading)}</h1><p class="page-intro">${escape(intro)}</p><div class="actions"><a class="button ui-primary" data-exercise-link data-app-screen="${screen}" href="${escape(appURL)}">${escape(text.ui.try)} <span aria-hidden="true">↗</span></a>${relatedTrainer}</div></section>
${topic==='home'&&!isAbout?related:''}
${isAbout?`<article class="lesson-body">${aboutPage.sections.map(renderSection).join('\n')}</article>`:editorial?renderEditorialBody(editorial,instrument,text):lessonBody(topic,instrument,text,{editorial:editorialEnabled})}
${topic!=='home'&&!isAbout?related:''}`;
 const nav=editorialEnabled&&!isAbout?renderTheoryNavigation(locale,instrument,topic,text,topicLabel):`<nav class="page-nav" aria-label="${escape(text.nav[0])}">${routes.topics.map((t,i)=>`<a href="${routes.route(locale,instrument,t)}"${!isAbout&&t===topic?' aria-current="page"':''}>${escape(i===0?catalog.Fundamentals:text.nav[i])}</a>`).join('')}</nav>`;
 const themedBody=editorialEnabled&&!isAbout?body.replace(/<section class="(page-hero[^\"]*)">/,(_,classes)=>`<section class="${classes}" data-family="${theoryTheme(topic,instrument).family}">`).replace('<h1>',theoryIcon(topic,instrument)+'<h1>').replace('<article class="lesson-body">',`<article class="lesson-body" data-family="${theoryTheme(topic,instrument).family}">`):body;
 return renderPage({locale,head,body:themedBody,skipLabel:text.ui.skip,header:{home,branding:brand,...(editorialEnabled&&!isAbout?{screenTitle:catalog['Music theory'],screenContext:catalog['Explanations, diagrams and tips']}: {})},navigation:nav,
  family:editorialEnabled&&!isAbout?'theory':undefined,
  styles:[...documentStyles,...(editorialEnabled&&!isAbout?['/controls.css?v=10.68.0','/theory.css?v=10.68.0']:[])],
  scripts:[...documentScripts,'/core/chord-library.js?v=10.53.0','/core/lesson-diagrams.js?v=10.57.0',editorialEnabled&&!isAbout?'/guide.js?v=10.68.0':'/guide.js?v=10.61.0'],
  footerHTML:renderDocumentFooter({locale,instrument,languages:pageLanguages,ui:text.ui,configId:'guideConfig',notation:topic==='chords'?text.notation:undefined})
 });
}
export function generatedFiles({editorial=false}={}){
 const files=new Map([['web/privacy.html',renderPrivacy()]]);
 const summaries = {
  home: ['Learn the fretboard','Learn notes, scales, triads and chords. Build a daily routine and test your fretboard knowledge.'],
  keyfinder: ['Key Finder','Find the key of a song'],
  tuner: ['Tuner','Tune your instrument'], routine: ['Daily Routine','Guided exercises in one key'],
  pentatonic:['Pentatonic','Explore pentatonic positions'], triads:['Triads','Explore triad inversions'],
  arpeggios:['Arpeggios','Play chord tones one at a time'], caged:['CAGED','Connect the five chord shapes'],
  chords:['Chords','Find chord shapes on the neck'], rhythm:['Rhythm','Practice strumming patterns'],
  quiz: ['Quiz','Test your knowledge'],
  fretmap: ['Fretboard Map','Find the root notes'], circle: ['Circle of Fifths','Visualize & practice']
 };
 const details = {
  pentatonic:'All 5 connected positions are visible. Select one to isolate it.',
  triads:'Play each three-note voicing together, then pick its notes separately. Notice which chord tone is lowest as you move up the neck.',
  arpeggios:'Play the chord tones one at a time with a steady pulse. Listen to the third, then return through the same notes.',
  caged:'Play each chord shape. Stacked notes sound together; × means mute.',
  chords:'Play each voicing, then move to the next shape of the same chord. Stacked numbers sound together; × marks a string to leave silent.',
  circle:'Read the degrees above each chord. Rotate the circle to transpose every progression.',
  rhythm:'Use any chord, or mute the strings.', quiz:'Touch any correct occurrence on the fretboard.'
 };
 const metadata = {}, menuLabels = {};
 for(const locale of routes.languages){
  const catalog=require(`../web/locales/${locale}.json`);
  menuLabels[locale]=Object.fromEntries(['Fretboard','Training','Tools','Music theory','Penta','Map','Fundamentals','Explanations, diagrams and tips'].map(key=>[key,catalog[key]]));
  const lessons=lessonCopy(locale);
  metadata[locale]=Object.fromEntries(Object.entries(summaries).map(([screen,keys])=>{
   const pair=keys.map(key=>catalog[key]);
   if(pair.some(value=>!value))throw new Error(`Missing ${locale} metadata for ${screen}`);
   if(screen==='fretmap')pair.push(lessons.notes[1]);
   else if(details[screen])pair.push(catalog[details[screen]]);
   return [screen,pair];
  }));
 }
 files.set('web/core/route-locales.js','// Generated by scripts/build-seo.mjs from the application catalogs.\nexport const routeLocales = '+JSON.stringify(metadata,null,2)+';\nexport const menuLabels = '+JSON.stringify(menuLabels,null,2)+';\n');
 const entries=[{url:origin+'/privacy'}];
 for(const instrument of routes.instruments)for(const screen of ['home',...screensForInstrument(instrument),...(instrument==='ukulele'?['arpeggios']:[])]){
  const alternates=appAlternates(screen,instrument);
  for(const {href} of alternates)entries.push({url:href,alternates});
 }
 for(const locale of routes.languages)for(const instrument of routes.instruments)for(const topic of routes.topics){
  const route=routes.route(locale,instrument,topic);
  files.set('web'+route+'index.html',render(locale,instrument,topic,null,editorial));
  entries.push({url:origin+route,lastmod:editorial&&topic==='home'&&editorialLocales.includes(locale)?'2026-12-12':publicPagesModified,alternates:documentAlternates(routes.languages,lang=>routes.route(lang,instrument,topic))});
 }
 if(editorial)for(const locale of editorialLocales)for(const instrument of routes.instruments)for(const {id} of editorialTopics){
  const route=editorialRoute(locale,instrument,id);
  files.set('web'+route+'index.html',render(locale,instrument,id,null,true));
  entries.push({url:origin+route,lastmod:'2026-12-12',alternates:documentAlternates(editorialLocales,lang=>editorialRoute(lang,instrument,id))});
 }
 for(const locale of Object.keys(legacy)){
  files.set('web'+legacy[locale].about+'index.html',render(locale,'guitar','home',legacy[locale].pages.find(p=>p.id==='about')));
  entries.push({url:origin+legacy[locale].about,lastmod:publicPagesModified,alternates:documentAlternates(Object.keys(legacy),lang=>legacy[lang].about)});
 }
 files.set('web/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.map(({url,lastmod,alternates=[]})=>{
  const links=alternates.map(a=>`<xhtml:link rel="alternate" hreflang="${a.lang}" href="${escape(a.href)}"/>`).join('');
  return `  <url><loc>${escape(url)}</loc>${lastmod?`<lastmod>${lastmod}</lastmod>`:''}${links}</url>`;
 }).join('\n')}
</urlset>\n`);
 return files;
}
async function main(){
 const check=process.argv.includes('--check'),files=generatedFiles({editorial:process.argv.includes('--editorial')}),stale=[];
 const outputIndex=process.argv.indexOf('--output');
 const output=outputIndex<0?null:process.argv[outputIndex+1];
 if(outputIndex>=0&&(!output||output.startsWith('--')))throw new Error('--output requires a directory');
 for(const [relative,content] of files){const filename=output?path.resolve(output,relative.slice('web/'.length)):path.join(root,relative);
  if(check){if(await fs.readFile(filename,'utf8').catch(()=>null)!==content)stale.push(relative);}
  else{await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,content);}
 }
 if(stale.length)throw new Error('Generated files are stale. Run node scripts/build-seo.mjs:\n'+stale.join('\n'));
 console.log(`${check?'Checked':'Generated'} ${files.size} public files.`);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
