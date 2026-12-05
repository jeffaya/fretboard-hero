(() => {
 'use strict';
 const data=JSON.parse(document.querySelector('#guideConfig').textContent);
 // Open the bundled HTML files when Capacitor serves this lesson.
 if (['android','ios'].includes(window.Capacitor?.getPlatform?.())) {
  for (const link of document.querySelectorAll('.page-nav a, .related-pages a, .language-picker a')) {
   link.setAttribute('href', link.getAttribute('href') + 'index.html');
  }
  for (const language of data.languages) language.href += 'index.html';
  for (const link of document.querySelectorAll('[data-app-screen]')) {
   const entry=new URL('/index.html',location.href);
   entry.search=new URLSearchParams({instrument:data.instrument,lang:data.locale,screen:link.dataset.appScreen});
   link.href=entry.href;
  }
 }
 // The document route is authoritative; a remembered instrument must never
 // relabel a guitar lesson as bass or display the wrong number of strings.
 window.FretboardDocumentBranding.apply(data.instrument,'/').catch(error=>console.error('Guide branding unavailable',error));
 window.FretboardDocumentShell.mount(data).catch(error=>console.error('Guide controls unavailable',error));
 const positions=document.querySelector('#chord-positions');if(!positions)return;
 const diagrams=window.FretboardLessonDiagrams,buttons=[...document.querySelectorAll('[data-chord-root]')];
 let root=7;
 function render(updateURL){
  buttons.forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.chordRoot)===root)));
  document.querySelector('#chord-summary').textContent=data.ui.root+': '+diagrams.rootName(root,data.notation);
  positions.innerHTML=diagrams.chordFamilies({instrument:data.instrument,root,ui:data.ui,notation:data.notation});
  const url=new URL(location.href);
  if(updateURL||url.searchParams.has('quality')){url.searchParams.set('root',root);url.searchParams.delete('quality');history.replaceState(null,'',url);}
 }
 function restore(){const search=new URLSearchParams(location.search),requested=Number(search.get('root'));
  root=search.has('root')&&Number.isInteger(requested)&&requested>=0&&requested<12?requested:7;
  render(false);
 }
 for(const button of buttons)button.addEventListener('click',()=>{root=Number(button.dataset.chordRoot);render(true);});
 window.addEventListener('popstate',restore);restore();
})();
