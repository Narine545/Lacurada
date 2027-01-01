import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {watchErrors} from './support/browser.mjs';
test.use({trace:'off'});
const KEY='lacurada.shop-approach.v1',VISIT='lacurada.aunt-visit.v1';
const state=page=>page.evaluate(()=>window.__lacuradaApproach?.state);
const local=(page,x,z)=>page.evaluate(async([x,z])=>(await import('/src/arrival/approachPlan.ts')).houseWorld(x,z),[x,z]);
async function face(page,x,z){
  // Real pointer drags, not camera assignment or a teleport/debug control.
  for(let i=0;i<4;i++){
    const s=await state(page);if(!s)return;const yaw=Math.atan2(x-s.x,z-s.z),delta=Math.atan2(Math.sin(yaw-s.yaw),Math.cos(yaw-s.yaw));
    if(Math.abs(delta)<.008)return;const turn=Math.max(-1.1,Math.min(1.1,delta));
    await page.mouse.move(590,420);await page.mouse.down();await page.mouse.move(590+turn/.004,420,{steps:3});await page.mouse.up();
  }
}
async function go(page,x,z){
  await face(page,x,z);await page.keyboard.down('KeyW');
  try{await page.waitForFunction(({x,z})=>{const s=window.__lacuradaApproach?.state;return !s || Math.hypot(x-s.x,z-s.z)<.25;},{x,z},{timeout:22000});}
  finally{await page.keyboard.up('KeyW');}
}
async function goLocal(page,x,z){const p=await local(page,x,z);await go(page,p.x,p.z);}
async function capture(page,name){
  if(!process.env.CAPTURE_REVIEW)return;
  await page.evaluate(()=>window.__lacuradaApproach?.pause(true));
  const cdp=await page.context().newCDPSession(page);
  try{const r=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(`.artifacts/${name}.png`,Buffer.from(r.data,'base64'));}
  finally{await cdp.detach();await page.evaluate(()=>window.__lacuradaApproach?.pause(false));}
}

test('Start → confined forest → actual shop door → saved interior → behind the counter → cellar → original candle-first table',async({page})=>{
  test.setTimeout(165000);const errors=watchErrors(page);
  page.on('console',m=>{if(m.type()==='error')console.log('Browser:',m.text().slice(0,800));});
  await page.setViewportSize({width:1200,height:850});await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    localStorage.setItem('lacurada.morana-prologue.v1','seen');
    // Software-GL test only. Production starts at native HD and keeps the
    // chosen original art; separate screenshots review the native walk.
    if(!localStorage.getItem('lacurada.walk-graphics.v1'))localStorage.setItem('lacurada.walk-graphics.v1',JSON.stringify({preset:'crisp',air:true,contactAO:true,scale:.5}));
    localStorage.setItem('lacurada.print-preferences.v2',JSON.stringify({quality:'balanced',cardSpeed:1,reducedMotion:true}));
  });
  await page.goto('/',{waitUntil:'networkidle'});await page.locator('#startVisit').click();
  await expect(page.locator('#shopApproach')).toHaveClass(/walk-ready/,{timeout:45000});
  await expect(page.locator('#frontDoor')).toBeHidden();await expect(page.locator('#shopApproach')).toHaveAttribute('data-area','forest');
  expect(await page.evaluate(()=>document.querySelector('#app').inert)).toBe(true);
  const source=await page.evaluate(()=>window.__lacuradaApproach.scene.metadata.approach);
  expect(source).toMatchObject({singlePath:true,ruins:false,sideLandmarks:false,portalDecorative:true});expect(source.trees).toBeGreaterThan(40);
  expect(await page.evaluate(key=>localStorage.getItem(key),VISIT)).toBeNull();
  await capture(page,'approach-live-start');
  await go(page,0,-6.55);await expect(page.locator('#walkInteract')).toHaveAttribute('data-target','front-door');
  const doorClosed=await state(page);expect(doorClosed.door).toBe(false);await page.keyboard.press('KeyE');
  await page.waitForFunction(()=>window.__lacuradaApproach.state.door && window.__lacuradaApproach.house.doors.front.rotation.y>1.1);
  await goLocal(page,0,-10.9);await expect(page.locator('#shopApproach')).toHaveAttribute('data-area','shop');
  await goLocal(page,0,-12.1);await capture(page,'approach-live-shop');
  // Optional presets are live and persisted, but never attached to the table.
  await page.locator('#walkGraphics').click();await page.locator('[data-walk-preset]').selectOption('psx360');
  await expect(page.locator('#shopApproach')).toHaveAttribute('data-preset','psx360');await page.locator('#walkCloseGraphics').click();
  await page.locator('#walkMenu').click();const paused=await state(page);
  await expect(page.locator('#startVisit')).toHaveText('Продолжить путь');await page.keyboard.press('KeyW');expect(await state(page)).toEqual(paused);
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);expect(saved.complete).toBe(false);expect(saved.door).toBe(true);
  expect(await page.evaluate(key=>localStorage.getItem(key),VISIT)).toBeNull();
  await page.reload({waitUntil:'networkidle'});await expect(page.locator('#startVisit')).toHaveText('Продолжить путь');await page.locator('#startVisit').click();
  await expect(page.locator('#shopApproach')).toHaveClass(/walk-ready/,{timeout:45000});
  expect(await state(page)).toEqual(saved);await expect(page.locator('#shopApproach')).toHaveAttribute('data-preset','psx360');
  await page.locator('#walkGraphics').click();await page.locator('[data-walk-preset]').selectOption('ps1');await expect(page.locator('#shopApproach')).toHaveAttribute('data-preset','ps1');
  await page.waitForFunction(()=>window.__lacuradaApproach.engine.getRenderHeight()===256);
  await page.locator('[data-walk-preset]').selectOption('crisp');await page.locator('#walkCloseGraphics').click();
  await goLocal(page,-1.7,-12.1);
  const stairs=await local(page,-3.27,-11.5);await face(page,stairs.x,stairs.z);await page.keyboard.press('KeyE');
  await expect(page.locator('#walkWhisper')).toContainText('Личные покои закрыты');
  await goLocal(page,-1.7,-16.1);await goLocal(page,2.95,-16.1);
  const cellar=await local(page,2.95,-17.9);await face(page,cellar.x,cellar.z);await expect(page.locator('#walkInteract')).toHaveAttribute('data-target','cellar-door');
  await page.keyboard.press('KeyE');await page.waitForFunction(()=>window.__lacuradaApproach.house.doors.cellar.rotation.y>1.1);
  await goLocal(page,2.95,-17.5);await goLocal(page,2.95,-22.95);
  await page.waitForFunction(()=>document.body.classList.contains('ready'),undefined,{timeout:45000});
  await expect(page.locator('#shopApproach')).toHaveCount(0);await expect(page.locator('#visitBegin')).toBeVisible();
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).complete,KEY)).toBe(true);
  expect(await page.evaluate(()=>window.__lacuradaScene.activeCamera._postProcesses.filter(Boolean).length)).toBe(0);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).stage,VISIT)).toBe('welcome');
  expect(errors).toEqual([]);
});

test('confirmed new game returns to the forest without losing the existing album or resetting twice on a mid-walk reload',async({page})=>{
  test.setTimeout(95000);const errors=watchErrors(page);await page.setViewportSize({width:1200,height:850});await page.emulateMedia({reducedMotion:'reduce'});
  // Lawful table state from the real director/persistence fixture.
  await page.goto('/tests/fixtures/menu.html?stage=playing',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__menuCheck?.ready);
  await page.evaluate(()=>{
    localStorage.setItem('lacurada.morana-prologue.v1','seen');localStorage.setItem('lacurada.aunt-introduction.v1',JSON.stringify({complete:true}));
    localStorage.setItem('lacurada.shop-approach.v1',JSON.stringify({version:1,complete:true}));
    localStorage.setItem('lacurada.walk-graphics.v1',JSON.stringify({preset:'crisp',air:true,contactAO:true,scale:.5}));
    localStorage.setItem('lacurada.print-preferences.v2',JSON.stringify({quality:'balanced',cardSpeed:1,reducedMotion:true}));
  });
  await page.goto('/',{waitUntil:'networkidle'});await page.locator('#startVisit').click();
  await page.waitForFunction(()=>document.body.classList.contains('ready'),undefined,{timeout:45000});
  const before=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),VISIT);
  await page.locator('#btnMainMenu').click();await page.locator('#newGame').click();await page.locator('#confirmNewGame').click();
  await expect(page.locator('#skipPrologue')).toBeVisible();await page.locator('#skipPrologue').click();
  await expect(page.locator('#shopApproach')).toHaveClass(/walk-ready/,{timeout:35000});await expect(page.locator('#frontDoor')).toBeHidden();
  const fresh=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),VISIT);
  expect(fresh.seed).not.toBe(before.seed);expect(fresh.owned).toEqual(before.owned);expect(fresh.deck).toEqual(before.deck);
  expect([fresh.wins,fresh.losses]).toEqual([before.wins,before.losses]);expect(fresh.story.trail).toEqual([]);
  expect((await state(page)).pendingSeed).toBeUndefined();
  await go(page,0,11.5);await page.locator('#walkMenu').click();
  const walk=await state(page);await page.reload({waitUntil:'networkidle'});await page.locator('#startVisit').click();
  await expect(page.locator('#shopApproach')).toHaveClass(/walk-ready/,{timeout:35000});expect(await state(page)).toEqual(walk);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),VISIT)).toEqual(fresh);
  expect(errors).toEqual([]);
});
