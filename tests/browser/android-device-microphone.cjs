// Runs against Chrome installed on the Android emulator, independently of the app WebView.
const {_android,expect}=require('@playwright/test');
const {ready,openMenu}=require('./fixtures.cjs');
const {checkRhythmMicrophoneRetry}=require('./rhythm-microphone.cjs');

async function check(origin){
  const [device]=await _android.devices();
  if(!device)throw Error('An Android device with Chrome is required');
  const deviceTimeout=45000;
  device.setDefaultTimeout(deviceTimeout);
  try{
    const browser=await device.launchBrowser({args:['--use-fake-device-for-media-stream'],permissions:[]});
    const page=await browser.newPage();
    await checkRhythmMicrophoneRetry(page,browser,origin,deviceTimeout);
    // Playwright accumulates grants per origin. Reset the Rhythm grant before testing tuner denial.
    await browser.clearPermissions();
    await browser.grantPermissions([],{origin});
    await page.goto(origin+'/?lang=en');
    // Standalone Playwright assertions have their own 5 s timeout. Allow the
    // same cold-start budget as the emulator while Chrome loads the app.
    await ready(page,{timeout:deviceTimeout});
    await page.locator('#homeTuner').click();
    const status=page.locator('.tuner-status');
    await expect(status).toContainText('site and browser app settings');
    await expect(page.locator('.tuner-mic')).toHaveAttribute('aria-checked','false');
    await browser.grantPermissions(['microphone'],{origin});
    await page.locator('.tuner-mic').click();
    await expect(page.locator('.tuner-mic')).toHaveAttribute('aria-busy','false');
    await expect(page.locator('.tuner-mic')).toHaveAttribute('aria-checked','true');
    await expect(status).not.toContainText(/denied|settings|off/i);
    await page.locator('.tuner-dialog .ui-modal-close').click();
    await openMenu(page,'routine');
    const routine=page.locator('#routineMic');
    await expect(routine).toHaveAttribute('aria-busy','false');await expect(routine).toHaveAttribute('aria-checked','true');
    await routine.click();await expect(page.locator('#routineMicStatus')).toHaveText('Microphone off');
    console.log('Chrome on Android passed Rhythm and tuner permission recovery and routine capture at '+origin);
    await browser.close();
  }finally{await device.close()}
}

check(process.argv[2]||'http://localhost:4173').catch(error=>{console.error(error);process.exitCode=1});
