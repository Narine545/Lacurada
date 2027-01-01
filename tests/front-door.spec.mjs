import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {watchErrors,idle} from './support/browser.mjs';
const {PNG}=createRequire(import.meta.url)('playwright-core/lib/utilsBundle');
test.use({trace:'off'});
// This file isolates the original candle/table entrance and authored prologue.
// shop-approach.spec.mjs covers the new walk without this completion marker.
test.beforeEach(async({page})=>{await page.addInitScript(()=>localStorage.setItem('lacurada.shop-approach.v1',JSON.stringify({version:1,complete:true})));});
const KEY='lacurada.aunt-visit.v1';
const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);

async function capture(page,path){
  const cdp=await page.context().newCDPSession(page);
  try{const result=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});const png=Buffer.from(result.data,'base64');if(path)await writeFile(path,png);return png;}
  finally{await cdp.detach();}
}
test('front door, saved card tempo, first-person story, black → candles → world, fast album and exact resume',async({page})=>{
  test.setTimeout(100_000);const errors=watchErrors(page);
  page.on('pageerror',e=>console.log('Browser exception:',e.message));
  page.on('console',m=>{if(m.type()==='error')console.log('Browser error:',m.text());});
  await page.setViewportSize({width:1200,height:867});await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/',{waitUntil:'networkidle'});
  await expect(page.locator('#startVisit')).toBeVisible({timeout:20_000});
  expect(await page.locator('#app').evaluate(n=>n.inert)).toBe(true);
  await page.locator('#frontSettings').click();
  await page.locator('#settingCardSpeed').evaluate(n=>{n.value='1.6';n.dispatchEvent(new Event('input',{bubbles:true}));});
  await expect(page.locator('#cardSpeedValue')).toHaveText('1,6×');
  await page.locator('#settingQuality').selectOption('balanced');
  await page.locator('#frontBack').click();await page.evaluate(()=>document.fonts.ready);
  if(process.env.CAPTURE_REVIEW)await capture(page,'.artifacts/morana-menu.png');
  await page.locator('#startVisit').click();
  await expect(page.locator('.story-text')).toContainText('Сестра моей мамы — маг Морана');
  await page.keyboard.press('Space');
  // A completed sentence advances; an in-flight sentence first finishes.
  const firstPage=Number(await page.locator('#frontDoor').getAttribute('data-story-page'));expect(firstPage).toBeLessThanOrEqual(1);
  if(process.env.CAPTURE_REVIEW)await capture(page,'.artifacts/morana-story.png');
  await page.keyboard.press('Space');
  const nextPage=Number(await page.locator('#frontDoor').getAttribute('data-story-page'));expect(nextPage).toBeGreaterThanOrEqual(1);expect(nextPage).toBeLessThanOrEqual(2);
  await page.waitForFunction(()=>window.__lacuradaScene?.isReady(),undefined,{timeout:35_000});
  await page.evaluate(()=>{
    const scene=window.__lacuradaScene;scene.getEngine().setHardwareScalingLevel(1.6);scene.getEngine().resize();window.__arrivalFrames=[];
    scene.onAfterRenderObservable.add(()=>{
      const e=scene.metadata?.entrance;if(!e)return;
      const isCandle=m=>{let n=m.parent;while(n){if(n.metadata?.lifeCandle)return true;n=n.parent;}return false;};
      window.__arrivalFrames.push({...e,world:scene.meshes.filter(m=>m.isVisible && m.isEnabled() && m.visibility>.001 && !isCandle(m)).length,hud:Number(getComputedStyle(document.querySelector('.masthead')).opacity)});
      // Freeze the first rendered black frame only for pixel capture. CDP
      // screenshots can otherwise outlast the 950ms pause on software GL.
      if(e.progress===0 && !window.__blackFrame){window.__blackFrame=true;window.__blackLoops=[...scene.getEngine()._activeRenderLoops];scene.getEngine().stopRenderLoop();}
    });
  });
  await page.locator('#skipPrologue').click();
  await page.waitForFunction(()=>window.__blackFrame===true);
  const black=PNG.sync.read(await capture(page,process.env.CAPTURE_REVIEW?'.artifacts/morana-black.png':undefined));
  expect(black.data.every((v,i)=>i%4===3 || v===0),'the pause is complete blackness, not a dim exposed table').toBe(true);
  await page.evaluate(()=>{const e=window.__lacuradaScene.getEngine();for(const loop of window.__blackLoops)e.runRenderLoop(loop);delete window.__blackLoops;});
  // A screenshot may take longer than a reveal phase on software WebGL.
  // Check the frames actually presented, not an already-passed transient state.
  await page.waitForFunction(()=>window.__arrivalFrames.some(e=>e.enemy>.99 && e.room===0));
  if(process.env.CAPTURE_REVIEW && await page.evaluate(()=>window.__lacuradaScene.metadata.entrance.room===0))await capture(page,'.artifacts/morana-candles.png');
  await page.waitForFunction(()=>document.body.classList.contains('ready'),undefined,{timeout:40_000});
  const frames=await page.evaluate(()=>window.__arrivalFrames);
  expect(frames.some(f=>f.player===1 && f.enemy===1 && f.room===0 && f.world===0 && f.hud===0)).toBe(true);
  expect(frames.some(f=>f.room>0 && f.hud===0)).toBe(true);
  expect(frames.some(f=>f.hud>0 && f.room>0)).toBe(true);
  await expect(page.locator('#visitBegin')).toBeVisible();
  expect(errors).toEqual([]);
});

test('stock colour and album stay faithful; the menu resumes the exact current match',async({page})=>{
  test.setTimeout(90_000);const errors=watchErrors(page);
  await page.setViewportSize({width:1200,height:867});await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    localStorage.setItem('lacurada.morana-prologue.v1','seen');
    localStorage.setItem('lacurada.print-preferences.v2',JSON.stringify({quality:'balanced',cardSpeed:1.6,reducedMotion:true}));
  });
  await page.goto('/',{waitUntil:'networkidle'});await page.locator('#startVisit').click();
  await page.waitForFunction(()=>document.body.classList.contains('ready'),undefined,{timeout:55_000});
  await expect(page.locator('#visitBegin')).toBeVisible();
  await page.locator('#visitAlbum').click();
  const images=page.locator('.collection-grid .hart');await expect(images).toHaveCount(8);
  await page.waitForFunction(()=>[...document.querySelectorAll('.collection-grid .hart')].every(n=>n.complete && n.naturalWidth>0),undefined,{timeout:5000});
  expect(await images.evaluateAll(nodes=>nodes.every(n=>n.src.includes('card-thumbnails/') && n.loading==='eager' && n.naturalWidth<=360))).toBe(true);
  const welcome=await saved(page);await page.locator('.collection-inspect').first().click();
  expect(await page.locator('.card-obverse .hart').getAttribute('src')).toContain('/cards/');
  await page.locator('#backToArchive').click();await page.locator('#collectionBack').click();
  expect(await saved(page)).toEqual(welcome);
  await page.locator('#visitBegin').click();await idle(page);
  await page.waitForFunction(()=>[...document.querySelectorAll('#hand [data-uid]')].length===4 && [...document.querySelectorAll('#hand [data-uid]')].every(n=>n.dataset.textureReady==='true'));
  const match=await saved(page);
  await page.locator('#btnSettings').click();await expect(page.locator('#settingCardSpeed')).toHaveValue('1.6');
  await page.locator('#settingMainMenu').click();await expect(page.locator('#startVisit')).toContainText('Вернуться за стол');
  expect(await page.locator('.front-black').evaluate(n=>getComputedStyle(n).opacity)).toBe('0');
  await page.keyboard.press('e');expect(await saved(page)).toEqual(match);
  await page.locator('#startVisit').click();await expect(page.locator('#frontDoor')).toBeHidden();expect(await saved(page)).toEqual(match);
  await expect(page.locator('#settingRoomGrade,#settingGrain')).toHaveCount(0);
  expect(await page.evaluate(()=>window.__lacuradaScene.activeCamera._postProcesses.filter(Boolean).length)).toBe(0);
  expect(await page.evaluate(()=>window.__lacuradaScene.customRenderTargets.some(t=>/stock|pigment bypass|grade/i.test(t.name)))).toBe(false);
  // Source-neutral materials are pixel-tested in card-colour.spec.mjs, rather
  // than reintroducing a deleted filter just to make this scene test change.
  expect(errors).toEqual([]);
});
