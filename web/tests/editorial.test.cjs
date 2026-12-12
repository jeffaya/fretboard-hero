const {test}=require('node:test'),assert=require('node:assert/strict');
const routes=require('../core/guide-routes.js');
const origin='https://fretboard-hero.com';
test('Editorial preview generates distinct translated articles with real links and native musical diagrams',async()=>{
 const {generatedFiles}=await import('../../scripts/build-seo.mjs');
 const {editorialTopics}=await import('../../scripts/lessons/editorial-topics.mjs');
 const {editorialLocales,editorialRoute}=await import('../../scripts/lessons/editorial-render.mjs');
 const {lessonCopy}=await import('../../scripts/lessons/translations.mjs');
 assert.equal(editorialTopics.length,32);
 assert.deepEqual(editorialLocales,routes.languages);
 const stable=generatedFiles(),preview=generatedFiles({editorial:true});
 assert.equal(preview.size-stable.size,editorialTopics.length*editorialLocales.length*routes.instruments.length);
 const sitemap=preview.get('web/sitemap.xml');
 for(const locale of editorialLocales)for(const instrument of routes.instruments){
  const home=preview.get('web'+routes.route(locale,instrument)+'index.html');
  assert.equal((home.match(/data-theory-card\b/g)||[]).length,editorialTopics.length+routes.topics.length-1);
  assert.match(home,/data-family="theory"/);
  for(const topic of editorialTopics){
   const path=editorialRoute(locale,instrument,topic.id),html=preview.get('web'+path+'index.html');
   assert.ok(home.includes('href="'+path+'"'),path);
   assert.ok(html.includes('rel="canonical" href="'+origin+path+'"'));
   assert.ok(sitemap.includes('<loc>'+origin+path+'</loc>'));
   assert.equal((html.match(/<h1>/g)||[]).length,1);
   assert.match(html,/data-app-screen=/);
   assert.doesNotMatch(html,/\{\{[A-G][♯♭]{0,2}\}\}/);
   if(topic.diagram){
    assert.match(html,/class="theory-note-sequence"/);
    assert.match(html,/class="diagram neck-diagram"/);
    for(const note of topic.diagram.notes)assert.ok(html.includes(lessonCopy(locale).notation[note]),path+' '+note);
   }
   for(const other of editorialLocales)assert.ok(html.includes('hreflang="'+other+'" href="'+origin+editorialRoute(other,instrument,topic.id)+'"'));
  }
 }
 assert.equal(preview.get('web/privacy.html'),stable.get('web/privacy.html'));
});

test('Editorial catalogue and articles reuse the home icons and the single shared footer; orientation is localized HTML',async()=>{
 const {generatedFiles}=await import('../../scripts/build-seo.mjs');
 const {lessonCopy}=await import('../../scripts/lessons/translations.mjs');
 const {tunings}=await import('../../scripts/lessons/tablature.mjs');
 const {renderTabOrientationCSS}=await import('../../scripts/lessons/tab-orientation.mjs');
 const preview=generatedFiles({editorial:true});
 for(const locale of routes.languages)for(const instrument of routes.instruments){
  const home=preview.get('web'+routes.route(locale,instrument)+'index.html');
  assert.equal((home.match(/data-theory-category data-family=/g)||[]).length,6);
  assert.match(home,/src="\/assets\/home\/penta\.svg"/);
  assert.match(home,/src="\/assets\/home\/rhythm\.svg"/);
  assert.equal((home.match(/<footer\b/g)||[]).length,1);
  const text=lessonCopy(locale),orientation=renderTabOrientationCSS(instrument,text);
  assert.doesNotMatch(orientation,/<(?:svg|img)\b/);
  assert.equal((orientation.match(/data-string=/g)||[]).length,tunings[instrument].labels.length*3);
  assert.equal((orientation.match(/data-fret="0"/g)||[]).length,3);
  for(const note of tunings[instrument].labels)assert.ok(orientation.includes(text.notation[note]));
  const tabs=preview.get('web'+routes.route(locale,instrument,'tabs')+'index.html');
  assert.ok(tabs.includes(orientation));
  assert.equal((tabs.match(/<footer\b/g)||[]).length,1);
 }
});

test('The expanded topics include all 14 localized definitions, exercises and checks',async()=>{
 const {expansionTopics,expansionCopy}=await import('../../scripts/lessons/editorial-expansion.mjs');
 assert.equal(expansionTopics.length,6);
 assert.deepEqual(Object.keys(expansionCopy).sort(),[...routes.languages].sort());
 for(const locale of routes.languages){
  const lessons=expansionCopy[locale];
  assert.equal(lessons.length,expansionTopics.length);
  for(const row of lessons){
   assert.equal(row.length,4);
   assert.ok(row.every(text=>text.trim().length>0));
  }
  if(locale!=='en')assert.notDeepEqual(lessons,expansionCopy.en);
 }
 const pitches={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11};
 for(const {diagram} of expansionTopics.filter(topic=>topic.diagram)){
  assert.equal(diagram.offsets.length,diagram.notes.length);
  diagram.notes.forEach((note,i)=>assert.equal((pitches[note[0]]+(note.includes('♯')?1:note.includes('♭')?-1:0)+12)%12,(diagram.root+diagram.offsets[i])%12));
 }
});
