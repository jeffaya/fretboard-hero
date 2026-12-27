const {test,expect,ready,openMenu,configure}=require('./fixtures.cjs');

// Feed the real key estimator and UI through the shared microphone boundary.
// This avoids needing a speaker or a copyrighted recording in browser CI.
async function installKeyInput(page){
 await page.route('**/core/microphone.js*',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:await response.text()+`
    (()=>{const original=window.FretboardMicrophone;
      window.FretboardMicrophone={...original,create(options){
        if(options.fftSize!==32768)return original.create(options);
        let state='off';const fftSize=32768,sampleRate=48000;
        const samples=new Float32Array(fftSize).fill(.03);
        function spectrum(chord){
          const bins=new Float32Array(fftSize/2).fill(-110);
          for(const [i,n] of chord.entries()){
            const hz=110*2**((7+n)/12);
            for(let h=1;h<=4;h++){
              const b=hz*h*fftSize/sampleRate;
              for(let k=Math.floor(b)-2;k<=Math.ceil(b)+2;k++)bins[k]=Math.max(bins[k],-20-i*2-(h-1)*12-10*(k-b)**2);
            }
          }
          return bins;
        }
        const chords=[[0,4,7],[5,9,12],[7,11,14],[0,4,7]].map(spectrum);
        const api={get state(){return state},start(){state='on';options.onState('on')},
          stop(){state='off';options.onState('off')}};
        window.keyInput={get state(){return state},finish(){
          const start=performance.now();
          for(let i=0;i<125&&state==='on';i++)options.onFrame({samples,spectrum:chords[i<45?0:i<65?1:i<85?2:3],sampleRate,fftSize,now:start+i*170});
        }};
        return api;
      }};
    })();
  `});
 });
}
for(const [instrument,strings] of [['guitar',6],['bass-4',4],['ukulele',4]])test(`Key Finder is free and hands the detected scale to Penta on ${instrument}`,async({page})=>{
 await configure(page,{unlocked:false});await installKeyInput(page);
 await page.goto('/?lang=en&instrument='+instrument);await ready(page);
 await openMenu(page,'keyfinder');await expect(page.locator('#keyResult')).toBeHidden();
 expect(await page.evaluate(()=>keyInput.state)).toBe('off');
 await page.locator('#keyListen').click();await expect(page.locator('#keyProgress')).toBeVisible();
 await page.evaluate(()=>keyInput.finish());
 await expect(page.locator('#keyDetectedTitle')).toHaveText('E major');
 await expect(page.locator('#keyFretboard [data-string-gauge]')).toHaveCount(strings);
 await expect(page.locator('#keyFretboard .neck-note').first()).toBeVisible();
 expect(await page.evaluate(()=>keyInput.state)).toBe('off');
 await page.locator('#keyRelative').click();
 await expect(page.locator('#keyRelative')).toHaveAttribute('aria-pressed','true');
 await page.locator('#keyOpenPenta').click();
 await expect(page.locator('#featureTitle')).toHaveText('C# MINOR');
 await expect(page.locator('#rootControls [data-root="C#"]')).toHaveAttribute('data-premium-locked','false');
 await expect(page.locator('#rootControls [data-root="D"]')).toHaveAttribute('data-premium-locked','true');
 await page.locator('#featureBoard [data-go="home"]').click();
 await openMenu(page,'pentatonic');
 await expect(page.locator('#featureTitle')).toHaveText('A MINOR');
 await expect(page.locator('#rootControls [data-root="C#"]')).toHaveAttribute('data-premium-locked','true');
});
test('Cancel and navigation stop the microphone without a false result',async({page})=>{
 await installKeyInput(page);await page.goto('/?lang=en');await ready(page);await openMenu(page,'keyfinder');
 await page.locator('#keyListen').click();await page.locator('#keyListen').click();
 expect(await page.evaluate(()=>keyInput.state)).toBe('off');
 await expect(page.locator('#keyResult')).toBeHidden();
 await page.locator('#keyListen').click();await page.locator('#keyfinder [data-go="home"]').click();
 expect(await page.evaluate(()=>keyInput.state)).toBe('off');
});
