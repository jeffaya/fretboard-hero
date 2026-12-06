const {expect}=require('@playwright/test');

// Shared by the mobile Playwright profile and Chrome installed on the emulator.
async function checkRhythmMicrophoneRetry(page, browser, origin, timeout=10000) {
  await browser.grantPermissions([], {origin});
  await page.addInitScript(() => {
    const capture=MediaDevices.prototype.getUserMedia;
    window.rhythmCaptureRequests=[];
    MediaDevices.prototype.getUserMedia=function(...args) {
      window.rhythmCaptureRequests.push(navigator.userActivation.isActive);
      return capture.apply(this,args);
    };
  });
  await page.goto(origin+'/guitar/rhythm?lang=en');
  const microphone=page.locator('#rhythmMic');
  const status=page.locator('#rhythmMicStatus');
  const preview=page.locator('#rhythmPreview');
  const nativeControl=page.locator('#rhythmMicRecovery microphone');
  await expect(page.locator('body')).toHaveAttribute('aria-busy','false',{timeout});
  const permission=()=>page.evaluate(async()=>(await navigator.permissions.query({name:'microphone'})).state);
  await expect.poll(permission,{timeout}).toBe('denied');
  await expect(status).toHaveText('Tap the microphone to start listening.');
  await expect(microphone).toHaveAttribute('aria-checked','false');
  expect(await page.evaluate(()=>window.rhythmCaptureRequests)).toEqual([]);

  if(await preview.getAttribute('aria-pressed')==='false')await preview.click();
  await expect(preview).toHaveAttribute('aria-pressed','true',{timeout});
  await microphone.click();
  await expect(status).toContainText('site and browser app settings',{timeout});
  expect(await page.evaluate(()=>window.rhythmCaptureRequests)).toEqual([true]);
  await expect(microphone).toHaveAttribute('aria-checked','false');
  if(await page.evaluate(()=>typeof window.HTMLMicrophoneElement==='function')){
    await expect(nativeControl).toBeVisible();
  }

  await browser.grantPermissions(['microphone'],{origin});
  await expect.poll(permission,{timeout}).toBe('granted');
  await microphone.click();
  await expect(status).toHaveText('Listening…',{timeout});
  await expect(microphone).toHaveAttribute('aria-busy','false');
  await expect(preview).toHaveAttribute('aria-pressed','true');
  await expect(nativeControl).toHaveCount(0);
  await microphone.click();
  await expect(status).toHaveText('Microphone off');
}

module.exports={checkRhythmMicrophoneRetry};
