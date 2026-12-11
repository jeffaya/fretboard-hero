(() => {
 'use strict';
 const data=JSON.parse(document.querySelector('#guideConfig').textContent);
 // Keep editorial links as crawlable web URLs in the initial document.
 // Capacitor needs explicit bundled files and its local application entry point.
 if (['android','ios'].includes(window.Capacitor?.getPlatform?.())) {
  const localDocument=href=>{
   const url=new URL(href,location.href);
   if(url.origin!==location.origin||!url.pathname.endsWith('/'))return href;
   url.pathname+='index.html';
   return url.pathname+url.search+url.hash;
  };
  for (const link of document.querySelectorAll('.page-nav a, .related-pages a, .language-picker a, [data-theory-link]')) {
   const href=link.getAttribute('href');
   if(href&&!href.startsWith('#'))link.setAttribute('href',localDocument(href));
  }
  for (const language of data.languages) language.href=localDocument(language.href);
  for (const link of document.querySelectorAll('.brand, [data-app-screen]')) {
   const target=new URL(link.getAttribute('href'),location.href);
   if(target.origin!==location.origin)continue;
   const entry=new URL('/index.html',location.href);
   entry.search=target.search;
   entry.searchParams.set('instrument',data.instrument);
   entry.searchParams.set('lang',data.locale);
   entry.searchParams.set('screen',link.dataset.appScreen||'home');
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
