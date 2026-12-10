const {routeURL} = require('../../web/core/routes.js');

const scenes = {
  '00-home': 'home',
  '01-routine': 'routine',
  '02-triads': 'routine',
  '03-pentatonic': 'pentatonic',
  '04-feedback': 'routine',
  '05-quiz': 'quiz',
  '06-tuner': 'tuner',
  '07-map': 'fretmap',
  '08-circle': 'circle'
};

// Only the local browser receives this input. The app's audio analyser, pitch detector,
// exercise gates, quiz engine, catalog and rendering are all the production implementations.
function initializeCapture({language, appInstrument}) {
  localStorage.setItem('fretboard-language', language);
  localStorage.setItem('fretboard-instrument', appInstrument);
  localStorage.setItem('fretboard-routine-microphone', 'off');
  localStorage.setItem('fretboard-tuner-microphone', 'off');
  let seed = 1, armed = false, input;
  Math.random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Offline Web Audio gives every parallel tab genuine, stable PCM and FFT data
  // without competing for a live audio device or waiting for a physical sample buffer.
  class CaptureInput extends EventTarget {
    constructor() {
      super();
      this.graph = new OfflineAudioContext(1, 48_000, 48_000);
      this.source = this.graph.createGain();
      this.sampleRate = this.graph.sampleRate;
      this.destination = this.graph.destination;
      this.state = 'running';
    }
    createGain() { return this.graph.createGain(); }
    createAnalyser() { return this.graph.createAnalyser(); }
    createMediaStreamSource() { return this.source; }
    resume() { return Promise.resolve(); }
    close() {
      this.state = 'closed';
      if (this.graph.state === 'suspended' && this.rendering) return this.graph.resume();
      return Promise.resolve();
    }
    async tone(midi) {
      for (let harmonic = 1; harmonic <= 4; harmonic++) {
        const voice = this.graph.createOscillator(), gain = this.graph.createGain();
        voice.frequency.value = 440 * 2 ** ((midi - 69) / 12) * harmonic;
        gain.gain.value = 0.09 / harmonic;
        voice.connect(gain).connect(this.source);
        voice.start();
      }
      // Half a second supplies even the bass analyser's 16,384-sample window.
      const ready = this.graph.suspend(0.5);
      this.rendering = this.graph.startRendering();
      await ready;
    }
  }
  const NativeAudio = window.AudioContext;
  window.AudioContext = function AudioContext(...args) {
    if (!armed) return new NativeAudio(...args);
    armed = false;
    input = new CaptureInput();
    return input;
  };
  navigator.mediaDevices.getUserMedia = async () => new MediaStream();
  // Retain the compositor frame callback even when the quiz clock is paused.
  const frame = window.requestAnimationFrame.bind(window);
  window.storeCapture = {
    painted: () => new Promise(resolve => frame(resolve)),
    seed(number) { seed = number; },
    armInput() { armed = true; },
    tone(midi) { return input.tone(midi); }
  };
}

async function prepareRoutine(page, exercise) {
  await page.evaluate(step => {
    const click = selector => {
      const button = document.querySelector(selector);
      if (!button) throw new Error('Unavailable routine control: ' + selector);
      button.click();
    };
    const mic = document.querySelector('#routineMic');
    if (mic.getAttribute('aria-checked') === 'true') mic.click();
    // Selecting the current key is a no-op. Reset through the actual controls so
    // an earlier preview of the same exercise cannot carry progress into this one.
    if (document.querySelector('#routineRootControls [data-value="A"].active')) click('#routineRootControls [data-value="B"]');
    window.storeCapture.seed({root: 5, scale: 2, triads: 3}[step]);
    click('#routineRootControls [data-value="A"]');
    click('#routineSteps [data-exercise="' + step + '"]');
    if (!document.querySelector('#routineSteps [aria-current="step"][data-exercise="' + step + '"]')) {
      throw new Error('Failed to select routine exercise: ' + step);
    }
  }, exercise);
}

async function awaitDetected(page, selector) {
  // This is a real audio stream. Advance the detector's frame clock in small
  // consecutive windows so a busy renderer cannot introduce fake gaps between notes.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 60_000)));
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      await page.clock.runFor(100);
      if (await page.locator(selector).count()) return;
    }
    const diagnostic = await page.evaluate(() => ({
      hidden: document.hidden, routine: document.querySelector('#routineMicStatus').textContent,
      routineMic: document.querySelector('#routineMic').getAttribute('aria-checked'),
      tuner: document.querySelector('.tuner-status')?.textContent
    }));
    throw new Error('Synthetic microphone input was not detected: ' + JSON.stringify(diagnostic));
  } finally {
    await page.clock.resume();
  }
}

async function feedback(page) {
  await prepareRoutine(page, 'root');
  await page.evaluate(() => {
    window.storeCapture.armInput(); document.querySelector('#routineMic').click();
  });
  await page.waitForFunction(() => document.querySelector('#routineMic[aria-checked=true][aria-busy=false]') &&
    document.querySelector('#routineBoard').getAttribute('role') === 'img');
  await page.evaluate(() => {
    const target = document.querySelector('#routineBoard [data-state="target"]');
    const course = FRETBOARD_ACTIVE_INSTRUMENT.courses[Number(target.dataset.string)];
    return window.storeCapture.tone(course.midi + Number(target.dataset.fret));
  });
  await awaitDetected(page, '#routineBoard [data-state="played"]');
}


async function tuner(page) {
  const mic = page.locator('.tuner-dialog[open] .tuner-mic');
  await mic.evaluate(button => { window.storeCapture.armInput(); button.click(); });
  await page.waitForFunction(() => document.querySelector('.tuner-mic[aria-checked=true][aria-busy=false]'));
  await page.evaluate(() => {
    const openA = FRETBOARD_ACTIVE_INSTRUMENT.courses.find(course => course.name === 'A');
    return window.storeCapture.tone(openA.midi);
  });
  await awaitDetected(page, '.tuner-dialog[open].in-tune');
}

// Use the displayed question and instrument tuning. Triggering the hit zone still
// goes through the real time gate, pitch-class comparison, score and streak updates.
function answerQuizQuestion() {
  const key = document.querySelector('#quizChord').textContent;
  const label = document.querySelector('#quizPrompt strong').textContent.toUpperCase();
  const root = Object.keys(MusicTheory.PC).find(note =>
    [null, 'minor', 'major'].some(quality => FretboardI18n.keyName(note, quality) === key));
  if (!root) throw new Error('Unrecognized quiz key: ' + key);
  const offset = [['ROOT', 0], ['5TH', 7], ['3RD', 4], ['♭3RD', 3]].find(([type]) =>
    label === FretboardI18n.text(type).toUpperCase() || label === type);
  if (!offset) throw new Error('Unrecognized quiz interval: ' + label);
  const target = (MusicTheory.PC[root] + offset[1]) % 12;
  const zone = [...document.querySelectorAll('.quiz-hit-zone')].find(el => {
    const course = FRETBOARD_ACTIVE_INSTRUMENT.courses[Number(el.dataset.string)];
    return (course.pc + Number(el.dataset.fret)) % 12 === target;
  });
  if (!zone) throw new Error('No correct quiz answer on the displayed neck');
  zone.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  if (!document.querySelector('.quiz-hit-correct')) throw new Error('Quiz did not register the correct answer');
}

async function quiz(page) {
  // Advance the real quiz timers consistently across renderers, languages and CI loads.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 60_000)));
  await page.locator('#startQuizButton').evaluate(button => button.click());
  for (let index = 0; index < 4; index++) {
    // New questions ignore input for 120 ms; correct hits reveal the note for 250 ms.
    await page.clock.fastForward(128);
    await page.evaluate(answerQuizQuestion);
    if (index < 3) await page.clock.fastForward(256);
  }
  await page.clock.fastForward(96);
  if (await page.locator('#comboCount').textContent() !== '5') throw new Error('Quiz streak did not reach ×5');
}

async function createCaptureWorker(browser, {baseURL, variant, locale, language, instrument}) {
  const appInstrument = instrument === 'bass' ? 'bass-4' : instrument;
  const context = await browser.newContext({
    viewport: {width: variant.width, height: variant.height},
    deviceScaleFactor: variant.dpr, hasTouch: variant.touch, locale, reducedMotion: 'reduce'
  });
  const errors = [];
  try {
    await context.addInitScript(initializeCapture, {language, appInstrument});
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    page.setDefaultTimeout(15_000);
    page.on('pageerror', err => errors.push(err.message));
    let clockInstalled = false;
    let viewport;
    async function setViewport(next) {
      if (viewport && next.width === viewport.width && next.height === viewport.height && next.dpr === viewport.dpr && next.touch === viewport.touch) return;
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: next.width, height: next.height, screenWidth: next.width, screenHeight: next.height,
        deviceScaleFactor: next.dpr, mobile: false,
        screenOrientation: next.width > next.height ? {type: 'landscapePrimary', angle: 90} : {type: 'portraitPrimary', angle: 0}
      });
      if (!viewport || next.touch !== viewport.touch) {
        await cdp.send('Emulation.setTouchEmulationEnabled', next.touch ? {enabled: true, maxTouchPoints: 1} : {enabled: false});
      }
      viewport = next;
    }
    const startURL = new URL(baseURL);
    startURL.searchParams.set('lang', language);

    async function captureScene(id, options = {}) {
      if (!Object.hasOwn(scenes, id)) throw new Error('Unknown capture scene: ' + id);
      const shots = options.shots ?? [options];
      if (!Array.isArray(shots) || !shots.length) throw new Error('At least one output viewport is required.');
      await setViewport(shots[0].variant ?? variant);
      const screen = scenes[id];
      const url = routeURL(screen, startURL, appInstrument).href;
      const number = Number(id.slice(0, 2)) + 1;
      if (page.url() === 'about:blank') {
        await page.goto(url, {waitUntil: 'domcontentloaded'});
        await page.waitForFunction(() => document.querySelector('#startupLoader[hidden]') && window.FretboardNavigation);
      } else if (screen !== await page.evaluate(() => window.FretboardNavigation.read())) {
        // The same navigation subscription handles deep links and browser Back in the app.
        await page.evaluate(destination => {
          history.pushState(null, '', destination);
          dispatchEvent(new PopStateEvent('popstate'));
        }, url);
      }
      await page.evaluate(seed => window.storeCapture.seed(seed), number);
      if (!clockInstalled && ['04-feedback', '05-quiz', '06-tuner'].includes(id)) {
        await page.clock.install();
        clockInstalled = true;
      }
      if (id === '01-routine' || id === '02-triads') await prepareRoutine(page, id === '01-routine' ? 'scale' : 'triads');
      if (id === '04-feedback') await feedback(page);
      if (id === '06-tuner') await tuner(page);
      if (id === '08-circle') {
        await page.evaluate(() => {
          if (document.querySelector('#circleKeyTitle').textContent !== FretboardI18n.keyName('G', 'major')) {
            document.querySelector('#circleNext').click();
          }
        });
      }
      try {
        if (id === '05-quiz') {
          await quiz(page);
        }
        const images = [], evidenceByShot = [];
        for (const shot of shots) {
          const {format = 'png', quality = 91, scale = 1} = shot;
          if (!['png', 'jpeg'].includes(format)) throw new Error('Unknown image format: ' + format);
          if (!Number.isFinite(scale) || scale <= 0) throw new Error('Invalid screenshot scale: ' + scale);
          const target = shot.variant ?? variant;
          await setViewport(target);
          if (id === '05-quiz') {
            // Resize fires a real viewport event; the app then renders its board in a frame on the quiz clock.
            await page.evaluate(() => window.storeCapture.painted());
            await page.clock.fastForward(16);
          }
          const evidence = await page.evaluate(async ({language, appInstrument, screen, target}) => {
            window.scrollTo(0, 0);
            await document.fonts.ready;
            // Wait for localized DOM mutations, SVG updates and the final compositor paint.
            await window.storeCapture.painted();
            if (innerWidth !== target.width || innerHeight !== target.height || Math.abs(devicePixelRatio - target.dpr) > 0.0001) throw new Error('Capture viewport did not settle');
            const {id, courses} = FRETBOARD_ACTIVE_INSTRUMENT;
            const actualLanguage = {html: document.documentElement.lang, app: FretboardI18n.locale};
            if (actualLanguage.html !== language || actualLanguage.app !== language) throw new Error('Wrong capture language: ' + JSON.stringify(actualLanguage));
            if (FRETBOARD_SITE_CONFIG.instrument !== appInstrument || !FRETBOARD_ACCESS.unlocked) throw new Error('Wrong capture instrument/configuration');
            if (FretboardNavigation.read() !== screen) throw new Error('Wrong capture route: ' + location.pathname);
            const active = screen === 'tuner' ? document.querySelector('.tuner-dialog[open]') : document.querySelector('.screen.active');
            if (!active || screen !== 'tuner' && document.body.dataset.screen !== screen) throw new Error('Wrong visible screen: ' + screen);
            return {
              language: actualLanguage, instrument: {id, strings: courses.length, product: FRETBOARD_ACTIVE_PRODUCT.name, tuning: courses.map(c => c.name)},
              screen, url: location.pathname + location.search, route: location.pathname, title: active.querySelector('h2, .section-heading')?.innerText ?? '',
              mic: document.querySelector('#routineMicStatus').innerText, visibleText: active.innerText
            };
          }, {language, appInstrument, screen, target});
          if (errors.length) throw new Error(errors.join('\n'));
          // A feature graphic needs the verified live home DOM, not a flattened viewport.
          if (id === '00-home' && options.renderHome) {
            const bytes = await options.renderHome(page);
            if (errors.length) throw new Error(errors.join('\n'));
            return {bytes, evidence};
          }
          const {data} = await cdp.send('Page.captureScreenshot', {
            format, ...(format === 'jpeg' ? {quality} : {}), optimizeForSpeed: true,
            fromSurface: true, captureBeyondViewport: scale !== 1,
            ...(scale !== 1 ? {clip: {x: 0, y: 0, width: target.width, height: target.height, scale}} : {})
          });
          const bytes = Buffer.from(data, 'base64');
          const dimensions = await require('sharp')(bytes).metadata();
          if (dimensions.width !== Math.round(target.width * target.dpr * scale) || dimensions.height !== Math.round(target.height * target.dpr * scale)) {
            throw new Error('Incorrect capture dimensions: ' + dimensions.width + 'x' + dimensions.height);
          }
          // Desktop goes straight to the ZIP, without the Play publisher's image checks.
          if (target.id === 'desktop') {
            const rule = require('../google-play/requirements.json').screenshotGroups.desktop;
            if (bytes.length > rule.maxBytes || dimensions.hasAlpha !== rule.alpha ||
                dimensions.channels !== 3 || dimensions.depth !== 'uchar' || dimensions.format !== format) {
              throw new Error('Invalid desktop capture: ' + id);
            }
          }
          images.push(bytes);
          evidenceByShot.push(evidence);
        }
        return options.shots ? {images, evidence: evidenceByShot[0], evidenceByShot} : {bytes: images[0], evidence: evidenceByShot[0]};
      } finally {
        if (id === '05-quiz' && clockInstalled) await page.clock.resume();
        if (id === '04-feedback' || id === '06-tuner') {
          await page.evaluate(selector => {
            const mic = document.querySelector(selector);
            if (mic?.getAttribute('aria-checked') === 'true') mic.click();
          }, id === '04-feedback' ? '#routineMic' : '.tuner-mic');
        }
      }
    }
    return {captureScene, close: () => context.close()};
  } catch (error) {
    await context.close();
    throw error;
  }
}

module.exports = {createCaptureWorker, scenes};
