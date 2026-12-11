import {createRequire} from 'node:module';
import {escape as e,renderRelated} from '../pages/components.mjs';
import {editorialTopics,editorialCopy} from './editorial-topics.mjs';
import {tunings} from './tablature.mjs';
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
const categoryIds=['fundamentals','scales','harmony','fretboard','rhythm','improvisation'];
const legacyCategories={notes:'fretboard',penta:'scales',triads:'harmony',chords:'harmony',routine:'rhythm',tabs:'fundamentals'};
export function editorialRoute(locale,instrument,id){
 if(!editorialLocales.includes(locale)||!editorialTopics.some(topic=>topic.id===id))throw new Error('Unknown editorial route: '+locale+'/'+id);
 return routes.route(locale,instrument)+id+'/';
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
export function renderEditorialLibrary(locale,instrument,text){
 if(!editorialLocales.includes(locale))return '';
 const headings=categories[locale];
 return categoryIds.map((id,index)=>{
  const existing=Object.entries(legacyCategories).filter(([,category])=>category===id).map(([topic])=>({
   label:text.nav[routes.topics.indexOf(topic)],description:text[topic][1],href:routes.route(locale,instrument,topic)
  }));
  const lessons=editorialTopics.filter(topic=>topic.category===id).map(({id})=>{
   const lesson=editorialLesson(locale,id,text.notation);
   return {label:lesson.title,description:lesson.definition,href:editorialRoute(locale,instrument,id)};
  });
  return renderRelated(headings[index],[...existing,...lessons]);
 }).join('\n');
}
export function renderEditorialRelated(locale,instrument,lesson,text){
 const pages=editorialTopics.filter(topic=>topic.category===lesson.category&&topic.id!==lesson.id).slice(0,4).map(({id})=>{
  const related=editorialLesson(locale,id,text.notation);
  return {label:related.title,description:related.definition,href:editorialRoute(locale,instrument,id)};
 });
 pages.push({label:text.nav[0],description:text.home[1],href:routes.route(locale,instrument)});
 return renderRelated(text.ui.choose,pages);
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
