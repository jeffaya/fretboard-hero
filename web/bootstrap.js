(() => {
  'use strict';
  // Capture APIs are unavailable on HTTP. Upgrade the public site before startup,
  // preserving deep links without redirecting native or local development origins.
  if(location.protocol==='http:'&&['fretboard-hero.com','www.fretboard-hero.com'].includes(location.hostname)){
    const secure=new URL(location.href);secure.protocol='https:';location.replace(secure.href);return;
  }
  const logo=document.querySelector('#home .hero-logo svg');
  const loadArtwork=asset=>new Promise(resolve=>{
    const artwork=logo.querySelector('image');
    artwork.addEventListener('load',()=>resolve(true),{once:true});
    artwork.addEventListener('error',()=>resolve(false),{once:true});
    artwork.setAttribute('href','/'+asset);
  });
  const CORE=[
    'music-theory','key-detector','key-finder','circle-of-fifths','circle-renderer','microphone','pitch-detector','chord-detector',
    'practice-completion','routine-guide','routine-melody','rhythm-patterns','routine-exercises','routine-renderer',
    'rhythm-input','rhythm-clock','rhythm-echo','rhythm-audio','rhythm-player','rhythm-session',
    'routine-encouragement','routine-session','tuning','fretboard-engine','fretboard-layout',
    'fretboard-appearance','fretboard-animation','fretboard-map','pentatonic-renderer','triad-engine','arpeggio-engine',
    'chord-engine','chord-library','circle-harmony-data','circle-harmony','quiz-engine','controls','product-shell'
  ].map(name=>`./core/${name}.js?v=${['fretboard-animation','pentatonic-renderer'].includes(name)?'10.65.5':name==='circle-harmony'?'10.65.4':name==='circle-harmony-data'?'10.65.2':name==='circle-renderer'?'10.65.1':name==='key-detector'?'10.66.2':name==='key-finder'?'10.66.1':'10.64.0'}`);
  const load=(src,type='text/javascript')=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.async=false;s.type=type;s.src=src.replace(/^\./,'');s.onload=resolve;s.onerror=()=>reject(new Error(`Unable to load ${src}`));document.head.appendChild(s);});
  const fail=err=>{document.body.setAttribute('aria-busy','false');console.error(err);document.body.innerHTML=`<main style="min-height:100vh;display:grid;place-items:center;background:#05080b;color:#f8fbff;font-family:system-ui;padding:24px"><div><h1 style="color:#ff3ec9">CONFIGURATION ERROR</h1><p>${String(err.message||err)}</p><p>Check <code>site.config.json</code> and README.md.</p></div></main>`;};
  (async()=>{
    try{
      await Promise.all([load('./core/i18n.js?v=10.66.1'),load('./core/product-wordmarks.js')]);
      await FretboardI18n.initialize();
      const response=await fetch('/site.config.json',{cache:'no-store'});if(!response.ok)throw new Error(`site.config.json returned HTTP ${response.status}`);
      const config=await response.json();
      await load('./core/instrument-selection.js?v=10.61.0');
      await load('./core/native-billing.js?v=10.49.10');
      const nativeUnlocked=await FretboardBilling.initialize(config);
      await load('./core/modal.js?v=10.52.0');
      await load('./core/access.js?v=10.61.0');
      window.FRETBOARD_ACCESS=FretboardAccess.create(config.nativeBilling===true?nativeUnlocked:await FretboardAccess.resolve(config,location.search));
      const defaultInstrument=config.instrument;
      config.instrument=FretboardInstrumentSelection.resolve(defaultInstrument);
      const entry=FretboardInstrumentSelection.catalog[config.instrument];
      window.FRETBOARD_SITE_CONFIG=Object.freeze({...config,defaultInstrument});
      // Fetch scripts concurrently while classic-script async=false preserves execution order.
      await Promise.all([...CORE,entry.instrument,entry.product].map(src=>load(src)));
      const instrument=window.FRETBOARD_INSTRUMENTS?.[entry.instrumentKey],product=window.FRETBOARD_PRODUCTS?.[entry.productKey];
      if(!instrument)throw new Error(`Instrument profile did not register: ${entry.instrumentKey}`);if(!product)throw new Error(`Product profile did not register: ${entry.productKey}`);
      const wordmark=FretboardWordmarks.get(FretboardI18n.locale,product.branding.instrumentName);
      window.FRETBOARD_ACTIVE_PRODUCT={...product,name:wordmark.name,instrument:entry.instrumentKey};window.FRETBOARD_ACTIVE_INSTRUMENT=instrument;
      document.documentElement.dataset.instrument=config.instrument;
      const artworkReady=loadArtwork(wordmark.asset).then(loaded=>{
        if(!loaded){
          logo.remove();
          document.querySelector('#home .hero-name').className='hero-logo-fallback';
        }
      });
      window.ProductShell.apply(product,instrument,wordmark.name);
      await load('./core/navigation.js?v=10.61.0','module');
      await load('./core/footer.js?v=10.52.0');
      await load('./core/guide-routes.js?v=10.61.0');
      await load('./home.js?v=10.61.0');
      await document.fonts.load('800 26px "Hero Condensed"').catch(()=>[]);
      await load('./app.js?v=10.66.0');
      FretboardBilling.attach();
      FretboardI18n.mount();
      FretboardNavigation.write(FretboardNavigation.read(),{replace:true});
      await load('./tuner.js?v=10.61.0');
      // A deep link hides the home SVG. Its image event may be deferred until Home is visible.
      if(FretboardNavigation.read()==='home')await artworkReady;
      document.body.removeAttribute('data-loading');
      document.body.setAttribute('aria-busy','false');
      document.querySelector('#startupLoader').hidden=true;
    }catch(err){fail(err);}
  })();
})();
