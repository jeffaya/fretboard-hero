import {expansionFrenchSlugs} from './editorial-expansion.mjs';
import {createRequire} from 'node:module';
import {escape as e} from '../pages/components.mjs';
import {editorialTopics,editorialCopy} from './editorial-topics.mjs';
import {tunings} from './tablature.mjs';
import {homeFeature} from '../../web/core/feature-menu.js';
const require=createRequire(import.meta.url);
const diagrams=require('../../web/core/lesson-diagrams.js');
const routes=require('../../web/core/guide-routes.js');

export const editorialLocales=routes.languages.filter(locale=>Object.hasOwn(editorialCopy,locale));
const categories={
  "en": [
    "Fundamentals",
    "Scales",
    "Harmony",
    "Fretboard",
    "Rhythm",
    "Improvisation"
  ],
  "fr": [
    "Fondamentaux",
    "Gammes",
    "Harmonie",
    "Manche",
    "Rythme",
    "Improvisation"
  ],
  "ja": [
    "基礎知識",
    "スケール",
    "和声",
    "指板",
    "リズム",
    "即興演奏"
  ],
  "es": [
    "Fundamentos",
    "Escalas",
    "Armonía",
    "Diapasón",
    "Ritmo",
    "Improvisación"
  ],
  "de": [
    "Grundlagen",
    "Tonleitern",
    "Harmonie",
    "Griffbrett",
    "Rhythmus",
    "Improvisation"
  ],
  "it": [
    "Fondamenti",
    "Scale",
    "Armonia",
    "Tastiera",
    "Ritmo",
    "Improvvisazione"
  ],
  "pt-BR": [
    "Fundamentos",
    "Escalas",
    "Harmonia",
    "Braço",
    "Ritmo",
    "Improvisação"
  ],
  "hi": [
    "बुनियादी ज्ञान",
    "स्केल",
    "हार्मनी",
    "फ्रेटबोर्ड",
    "ताल",
    "तात्कालिक रचना"
  ],
  "id": [
    "Dasar-dasar",
    "Tangga nada",
    "Harmoni",
    "Papan nada",
    "Ritme",
    "Improvisasi"
  ],
  "ko": [
    "기초",
    "음계",
    "화성",
    "지판",
    "리듬",
    "즉흥 연주"
  ],
  "zh-CN": [
    "基础知识",
    "音阶",
    "和声",
    "指板",
    "节奏",
    "即兴演奏"
  ],
  "ar": [
    "الأساسيات",
    "السلالم",
    "الهارموني",
    "لوحة الأصابع",
    "الإيقاع",
    "الارتجال"
  ],
  "bn": [
    "মৌলিক বিষয়",
    "স্কেল",
    "হারমনি",
    "ফ্রেটবোর্ড",
    "ছন্দ",
    "তাৎক্ষণিক সুর"
  ],
  "ru": [
    "Основы",
    "Гаммы",
    "Гармония",
    "Гриф",
    "Ритм",
    "Импровизация"
  ]
};
const searchLabels={
  "en": [
    "Search lessons",
    "Lessons found"
  ],
  "fr": [
    "Rechercher un cours",
    "Cours trouvés"
  ],
  "es": [
    "Buscar lecciones",
    "Lecciones encontradas"
  ],
  "de": [
    "Lektionen suchen",
    "Gefundene Lektionen"
  ],
  "it": [
    "Cerca lezioni",
    "Lezioni trovate"
  ],
  "pt-BR": [
    "Buscar aulas",
    "Aulas encontradas"
  ],
  "hi": [
    "पाठ खोजें",
    "मिले पाठ"
  ],
  "id": [
    "Cari pelajaran",
    "Pelajaran ditemukan"
  ],
  "ja": [
    "レッスンを検索",
    "見つかったレッスン"
  ],
  "ko": [
    "레슨 검색",
    "검색된 레슨"
  ],
  "zh-CN": [
    "搜索课程",
    "找到的课程"
  ],
  "ar": [
    "ابحث عن درس",
    "الدروس الموجودة"
  ],
  "bn": [
    "পাঠ খুঁজুন",
    "পাওয়া পাঠ"
  ],
  "ru": [
    "Поиск уроков",
    "Найдено уроков"
  ]
};
const categoryIds=['fundamentals','scales','harmony','fretboard','rhythm','improvisation'];
const frenchSlugs=['accordage','intervalles','octaves','gamme-chromatique','gamme-majeure','gamme-mineure-naturelle','pentatonique-majeure','gamme-blues','modes','relier-les-positions','renversements','accords-majeurs','accords-mineurs','accords-de-septieme','harmonisation','progressions-d-accords','cercle-des-quintes','caged','memoriser-le-manche','fondamentales','tempo','subdivisions','signatures-rythmiques','rythme-main-droite','notes-cibles','phrases-musicales',...expansionFrenchSlugs];
const legacyCategories={notes:'fretboard',penta:'scales',triads:'harmony',chords:'harmony',routine:'rhythm',tabs:'fundamentals'};
const categoryFeatures={fundamentals:['theory','fundamentals'],scales:['fretboard','pentatonic'],harmony:['theory','circle'],fretboard:['fretboard','fretmap'],rhythm:['training','rhythm'],improvisation:['fretboard','pentatonic']};
const featureFamilies={fundamentals:'theory',circle:'theory',pentatonic:'fretboard',triads:'fretboard',arpeggios:'fretboard',caged:'fretboard',chords:'fretboard',fretmap:'fretboard',rhythm:'training',routine:'training',tuner:'training',quiz:'training'};
const legacyFeatures={notes:'fretmap',penta:'pentatonic',triads:'triads',chords:'chords',routine:'routine',tabs:'fundamentals',home:'fundamentals'};
export function theoryTheme(topic,instrument){
 const category=categoryFeatures[topic];
 const slot=category?.[1]||legacyFeatures[topic]||editorialTopics.find(item=>item.id===topic)?.screen||'fundamentals';
 const feature=homeFeature(Object.hasOwn(featureFamilies,slot)?slot:'fundamentals',instrument);
 return {family:category?.[0]||featureFamilies[slot]||'theory',icon:feature.icon};
}
export function theoryIcon(topic,instrument){
 const {icon}=theoryTheme(topic,instrument);
 return '<img class="theory-icon" src="'+e(icon)+'" alt="" width="48" height="48" loading="lazy" decoding="async">';
}
function theoryCard(page,instrument,searchable=false){
 const {family}=theoryTheme(page.topic,instrument);
 return '<a class="card theory-card" data-family="'+family+'"'+(searchable?' data-theory-card':'')+' href="'+e(page.href)+'">'+
  '<div class="theory-card-heading">'+theoryIcon(page.topic,instrument)+'<h3>'+e(page.label)+'</h3><span class="theory-card-arrow" aria-hidden="true">→</span></div><p>'+e(page.description)+'</p></a>';
}
export function renderTheoryRelated(title,pages,instrument){
 return '<section class="related-pages theory-related"><h2>'+theoryIcon('home',instrument)+e(title)+'</h2><div class="cards">'+pages.map(page=>theoryCard(page,instrument)).join('')+'</div></section>';
}
export function editorialRoute(locale,instrument,id){
 if(!editorialLocales.includes(locale)||!editorialTopics.some(topic=>topic.id===id))throw new Error('Unknown editorial route: '+locale+'/'+id);
 return routes.route(locale,instrument)+(locale==='fr'?frenchSlugs[editorialTopics.findIndex(topic=>topic.id===id)]:id)+'/';
}
export function localizeMusic(value,notation){
 return value.replace(/\{\{([A-G][♯♭]{0,2})\}\}/g,(_,note)=>{
  if(!Object.hasOwn(notation,note))throw new Error('Missing notation: '+note);
  return notation[note];
 });
}
export function editorialLesson(locale,id,notation){
 const index=editorialTopics.findIndex(topic=>topic.id===id);
 if(index<0||!editorialLocales.includes(locale))return null;
 const row=editorialCopy[locale][index];
 if(!row||row.length!==4||row.some(value=>!value.trim()))throw new Error('Incomplete editorial lesson: '+locale+'/'+id);
 const [title,definition,exercise,check]=row.map(value=>localizeMusic(value,notation));
 return {...editorialTopics[index],title,definition,exercise,check};
}
export function editorialScreen(lesson,instrument){
 if(lesson.screen==='triads'&&instrument==='bass-4')return 'arpeggios';
 if(lesson.screen==='chords'&&instrument==='guitar')return 'caged';
 if(lesson.screen==='caged'&&instrument!=='guitar')return 'chords';
 return lesson.screen;
}
export function editorialCategoryLinks(locale){
 return categoryIds.map((id,index)=>({id,label:categories[locale][index]}));
}
export function renderEditorialLibrary(locale,instrument,text){
 if(!editorialLocales.includes(locale))return '';
 const [search,results]=searchLabels[locale];
 const cards=editorialCategoryLinks(locale).map(({id,label})=>{
  const existing=Object.entries(legacyCategories).filter(([,category])=>category===id).map(([topic])=>({
   topic,label:text.nav[routes.topics.indexOf(topic)],description:text[topic][1],href:routes.route(locale,instrument,topic)
  }));
  const lessons=editorialTopics.filter(topic=>topic.category===id).map(({id})=>{
   const lesson=editorialLesson(locale,id,text.notation);
   return {topic:id,label:lesson.title,description:lesson.definition,href:editorialRoute(locale,instrument,id)};
  });
  const {family}=theoryTheme(id,instrument);
  return '<section id="theory-'+id+'" class="related-pages theory-category" data-theory-category data-family="'+family+'"><h2>'+theoryIcon(id,instrument)+e(label)+' <span class="theory-count">'+(existing.length+lessons.length)+'</span></h2><div class="cards">'+[...existing,...lessons].map(page=>theoryCard(page,instrument,true)).join('')+'</div></section>';
 }).join('\n');
 return '<div id="theory-catalogue"><form class="theory-search" role="search" data-theory-search hidden><label for="theory-query">'+e(search)+'</label><input id="theory-query" type="search" autocomplete="off"><output for="theory-query" aria-live="polite" data-results-label="'+e(results)+'"></output></form>'+cards+'</div>';
}
const breadcrumbLabels={en:'Breadcrumb',fr:'Fil d’Ariane',es:'Ruta de navegación',de:'Brotkrumennavigation',it:'Percorso di navigazione','pt-BR':'Caminho de navegação',hi:'नेविगेशन पथ',id:'Jalur navigasi',ja:'パンくずリスト',ko:'탐색 경로','zh-CN':'面包屑导航',ar:'مسار التنقل',bn:'নেভিগেশন পথ',ru:'Навигационная цепочка'};
export function renderTheoryNavigation(locale,instrument,topic,text,topicLabel){
 const home=routes.route(locale,instrument),links=editorialCategoryLinks(locale);
 const isHome=topic==='home';
 const category=editorialTopics.find(item=>item.id===topic)?.category||legacyCategories[topic];
 const categoryLink=links.find(item=>item.id===category);
 const root='<a href="'+e(home)+'" data-family="theory"'+(isHome?' aria-current="page"':'')+'>'+theoryIcon('home',instrument)+e(text.nav[0])+'</a>';
 const menu='<nav class="page-nav" aria-label="'+e(text.nav[0])+'">'+root+links.map(item=>{
  const href=(isHome?'':home)+'#theory-'+item.id;
  return '<a data-family="'+theoryTheme(item.id,instrument).family+'" href="'+e(href)+'"'+(item.id===category?' aria-current="location"':'')+'>'+theoryIcon(item.id,instrument)+e(item.label)+'</a>';
 }).join('')+'</nav>';
 if(isHome)return menu;
 const separator='<span class="theory-crumb-separator" aria-hidden="true">›</span>';
 const parent=(label,href,family,first=false)=>'<li data-family="'+family+'">'+(first?'':separator)+'<a data-theory-link href="'+e(href)+'">'+e(label)+'</a></li>';
 const breadcrumb='<nav class="theory-breadcrumb" aria-label="'+e(breadcrumbLabels[locale])+'"><ol role="list">'+
  parent(text.nav[0],home,'theory',true)+
  (categoryLink?parent(categoryLink.label,home+'#theory-'+categoryLink.id,theoryTheme(categoryLink.id,instrument).family):'')+
  '<li data-family="'+theoryTheme(topic,instrument).family+'">'+separator+'<span aria-current="page">'+e(topicLabel)+'</span></li></ol></nav>';
 return menu+breadcrumb;
}
export function renderEditorialRelated(locale,instrument,lesson,text){
 const connections={
  'relative-keys':['circle-of-fifths','major-scale','minor-scale','harmonization'],
  'harmonic-minor':['minor-scale','major-scale','seventh-chords','chord-progressions'],
  'arpeggio-basics':['inversions','major-chords','minor-chords','voice-leading'],
  'voice-leading':['inversions','arpeggio-basics','chord-progressions','target-notes'],
  'syncopation':['subdivisions','tempo','time-signatures','strumming'],
  'call-and-response':['phrasing','target-notes','connecting-positions','blues-scale'],
  'minor-scale':['harmonic-minor','relative-keys','major-scale','modes'],
  'inversions':['voice-leading','arpeggio-basics','major-chords','minor-chords'],
  'phrasing':['call-and-response','target-notes','connecting-positions','syncopation'],
  'subdivisions':['syncopation','tempo','time-signatures','strumming'],
  'circle-of-fifths':['relative-keys','harmonization','chord-progressions','major-scale']
 };
 const ids=connections[lesson.id]||editorialTopics.filter(topic=>topic.category===lesson.category&&topic.id!==lesson.id).slice(0,4).map(topic=>topic.id);
 const pages=ids.map(id=>{
  const related=editorialLesson(locale,id,text.notation);
  return {topic:id,label:related.title,description:related.definition,href:editorialRoute(locale,instrument,id)};
 });
 return renderTheoryRelated(text.ui.choose,pages,instrument);
}
function nativeExample(lesson,instrument,text){
 const {notation,ui}=text;
 if(!lesson.diagram)return '';
 const {root,offsets,notes}=lesson.diagram,labels=notes.map(note=>{
  if(!Object.hasOwn(notation,note))throw new Error('Missing notation: '+note);
  return notation[note];
 });
 const title=lesson.title+' · '+labels.join(' · ');
 const list='<p class="theory-note-sequence" dir="ltr">'+labels.map((label,i)=>'<span'+(i===0?' class="theory-root"':'')+'>'+e(label)+'</span>').join('')+'</p>';
 // The diagrams retain written scale degrees instead of guessing enharmonic names.
 const views=[[0,5],[6,12]].map(([from,to])=>diagrams.fretboard({instrument,root,intervals:offsets,from,to,ui,notation,noteNames:labels,title:title+' · '+ui.fret+' '+from+'–'+to}));
 return '<div class="theory-example"><h3>'+e(text.pedagogy.example)+'</h3>'+list+'<div class="note-map">'+views.join('')+'</div></div>';
}
export function renderEditorialBody(lesson,instrument,text){
 const {ui}=text;
 const headings=[['understand',ui.understand],['practice',ui.play],['check',ui.listen]];
 const nav='<nav class="theory-toc" aria-label="'+e(ui.choose)+'"><ol>'+headings.map(([id,label])=>'<li><a href="#'+id+'">'+e(label)+'</a></li>').join('')+'</ol></nav>';
 const section=(id,label,body,extra='')=>'<section class="content-section" id="'+id+'"><h2>'+e(label)+'</h2><p>'+e(body)+'</p>'+extra+'</section>';
 return '<article class="lesson-body">'+nav+
  section('understand',ui.understand,lesson.definition,lesson.id==='tuning'?'<p class="tuning-note">'+e(tunings[instrument].labels.slice().reverse().map(note=>text.notation[note]).join(' · '))+'</p>':'')+
  nativeExample(lesson,instrument,text)+
  section('practice',ui.play,lesson.exercise)+
  section('check',ui.listen,lesson.check)+'</article>';
}
