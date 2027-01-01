import {enterVisit} from './support/browser.mjs';
import {test,expect} from '@playwright/test';
import {clickHand,idle,layoutReady,viewReady,watchErrors} from './support/browser.mjs';
import {writeFile} from 'node:fs/promises';

test.use({screenshot:'off'});

const KEY='lacurada.aunt-visit.v1';
const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);

/** Only legal actions: a fresh randomized eight-card visit, two free embers
 * and one bell/draw. No patched stats, resources, RNG or live game objects. */
async function beforeFlyingSummon(page){
  return page.evaluate(async key=>{
    const {VisitSession,parseVisit}=await import('/src/game/visitSession.ts');
    for(let seed=1;seed<=64;seed++){
      const initial=new VisitSession(seed);initial.newVisit(seed);
      const crown=initial.engine.hand.find(c=>c.defId==='hero_crowqueen');if(!crown)continue;
      for(let first=0;first<4;first++){
        const v=VisitSession.restore(initial.snapshot()),ember=v.engine.hand.find(c=>c.defId==='ember');
        if(!v.play(ember.uid,first).ok || !v.bell().ok || v.stage!=='playing' || !v.engine.playerBoard.some(u=>u?.uid===ember.uid))continue;
        if(!v.draw('side').ok)continue;
        const second=v.engine.hand.find(c=>c.defId==='ember');
        const lane=v.engine.playerBoard.findIndex(u=>!u);if(!second || !v.play(second.uid,lane).ok)continue;
        const plan=v.engine.legalPlays(crown.uid).find(p=>p.sacrifices.length===2);if(!plan)continue;
        const state=v.snapshot();if(!parseVisit(state))throw new Error('Invalid flying-card fixture');
        localStorage.setItem(key,JSON.stringify(state));return {uid:crown.uid,...plan};
      }
    }
    throw new Error('No legal flying-card setup found');
  },KEY);
}

// Project actual stock, not a DOM bounding box which could hide a clipped hit
// region. Sampling includes the top of the raised face outside its flat slot.
async function flyingFace(page,uid){
  return page.evaluate(uid=>{
    const scene=window.__lacuradaScene,mesh=scene.getMeshByName(`Table stock:${uid}`);mesh.computeWorldMatrix(true);
    const m=scene.getTransformMatrix().m,w=mesh.getWorldMatrix().m,b=mesh.getBoundingInfo().boundingBox,r=document.querySelector('#renderCanvas').getBoundingClientRect();
    return [[b.maximum.x,b.minimum.z],[b.minimum.x,b.minimum.z],[b.minimum.x,b.maximum.z],[b.maximum.x,b.maximum.z]].map(([x,z])=>{
      const X=x*w[0]+z*w[8]+w[12],Y=x*w[1]+z*w[9]+w[13],Z=x*w[2]+z*w[10]+w[14],q=X*m[3]+Y*m[7]+Z*m[11]+m[15];
      return {x:r.x+((X*m[0]+Y*m[4]+Z*m[8]+m[12])/q*.5+.5)*r.width,y:r.y+(-(X*m[1]+Y*m[5]+Z*m[9]+m[13])/q*.5+.5)*r.height};
    });
  },uid);
}

test('speech avoids occupied HUD; normal-motion cards burn and fly with full-face input',async({page})=>{
  test.setTimeout(110_000);const errors=watchErrors(page);
  await page.setViewportSize({width:1200,height:867});await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/',{waitUntil:'networkidle'});await enterVisit(page);await expect(page.locator('#visitBegin')).toBeVisible({timeout:40_000});
  await page.locator('#visitBegin').click();await idle(page);await viewReady(page,'seated');
  const aside=page.locator('.aunt-line');await expect(aside).toBeVisible();await expect(aside).toHaveAttribute('data-placement','clear');
  expect(await aside.evaluate(n=>{
    const a=n.getBoundingClientRect();return [...document.querySelectorAll('.masthead,.table-look,.chapter-strip,#phaseLabel,.table-resources,.colophon')].filter(e=>{
      const b=e.getBoundingClientRect();return Math.min(a.right,b.right)>Math.max(a.left,b.left) && Math.min(a.bottom,b.bottom)>Math.max(a.top-22,b.top);
    }).map(e=>e.id||e.className);
  })).toEqual([]);
  const action=await beforeFlyingSummon(page);
  await page.reload({waitUntil:'networkidle'});await enterVisit(page);await idle(page);await layoutReady(page);
  await page.evaluate(uid=>{
    const s=window.__lacuradaScene;window.__paperSamples={burn:false,shader:false,embers:false};
    s.onAfterRenderObservable.add(()=>{
      const f=s.metadata?.boardMotion,samples=window.__paperSamples;
      if(f?.burning && f.progress>.1 && f.progress<.9){
        const m=s.getMeshByName(`Table stock:${f.uid}`),fx=m?.material?.pluginManager?.getPlugin('Live paper — char, ember edge and impact ink');
        samples.burn ||= fx?.burn>.1;
        samples.shader ||= !!m?.subMeshes?.[0]?.effect?.fragmentSourceCode.includes('float torn=');
      }
      samples.embers ||= s.particleSystems.some(p=>p.getActiveCount()>0 && p.renderingGroupId===1);
    });
  },action.uid);
  const before=await saved(page);
  await clickHand(page,action.uid);await viewReady(page,'field');
  for(const uid of action.sacrifices){
    await expect(page.locator(`[data-unit-uid="${uid}"]`)).toBeVisible();await page.locator(`[data-unit-uid="${uid}"]`).click();
    expect(await page.evaluate(uid=>window.__lacuradaScene.getMeshByName(`Table stock:${uid}`).metadata.sacrifice.state,uid)).toBe('marked');
  }
  await page.keyboard.press('Backspace');await viewReady(page,'seated');expect(await saved(page)).toEqual(before);
  for(const uid of action.sacrifices)expect(await page.evaluate(uid=>window.__lacuradaScene.getMeshByName(`Table stock:${uid}`).metadata.sacrifice,uid)).toBeNull();
  await clickHand(page,action.uid);await viewReady(page,'field');
  for(const uid of action.sacrifices)await page.locator(`[data-unit-uid="${uid}"]`).click();
  await page.locator(`[data-place="${action.lane}"]`).click();await idle(page);await viewReady(page,'seated');
  await page.locator('#lookField').click();await viewReady(page,'field');
  await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`Table stock:${uid}`)?.metadata.floatHeight>.14,action.uid);
  expect((await saved(page)).combat.playerBoard[action.lane]?.uid).toBe(action.uid);
  const paper=await page.evaluate(()=>window.__paperSamples);expect(paper.burn).toBe(true);expect(paper.shader).toBe(true);expect(paper.embers).toBe(true);
  const q=await flyingFace(page,action.uid);
  const misses=await page.evaluate(({uid,q})=>{
    const node=document.querySelector(`[data-unit-uid="${uid}"]`),miss=[];
    for(const u of[.12,.5,.88])for(const v of[.1,.5,.88]){
      const x=(q[0].x*(1-u)+q[1].x*u)*(1-v)+(q[3].x*(1-u)+q[2].x*u)*v,y=(q[0].y*(1-u)+q[1].y*u)*(1-v)+(q[3].y*(1-u)+q[2].y*u)*v;
      if(document.elementFromPoint(x,y)?.closest('[data-unit-uid]')!==node)miss.push({u,v});
    }return miss;
  },{uid:action.uid,q});expect(misses,'top, centre and sides of the hovering card remain native click targets').toEqual([]);
  await page.mouse.click(q[0].x*.55+q[1].x*.3+q[3].x*.15,q[0].y*.55+q[1].y*.3+q[3].y*.15);
  await expect(page.locator('dialog.card-detail-dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('dialog[open]')).toHaveCount(0);
  if(process.env.CAPTURE_REVIEW){
    const cdp=await page.context().newCDPSession(page),shot=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    await writeFile('.artifacts/table-effects.png',Buffer.from(shot.data,'base64'));await cdp.detach();
  }
  expect(errors).toEqual([]);
});

test('airborne contact keeps upward-lit paper, resolves the strike once and cleans up finite embers',async({page})=>{
  test.setTimeout(65_000);const errors=watchErrors(page);
  await page.setViewportSize({width:1200,height:867});await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/',{waitUntil:'networkidle'});await enterVisit(page);await expect(page.locator('#visitBegin')).toBeVisible({timeout:35_000});
  const action=await beforeFlyingSummon(page);
  await page.evaluate(async({key,action})=>{
    const {VisitSession,parseVisit}=await import('/src/game/visitSession.ts');
    const v=VisitSession.restore(JSON.parse(localStorage.getItem(key)));
    if(!v.play(action.uid,action.lane,action.sacrifices).ok || !parseVisit(v.snapshot()))throw new Error('Illegal airborne-contact fixture');
    localStorage.setItem(key,JSON.stringify(v.snapshot()));
  },{key:KEY,action});
  await page.reload({waitUntil:'networkidle'});await enterVisit(page);await idle(page);await layoutReady(page);
  await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`Table stock:${uid}`)?.metadata.floatHeight>.14,action.uid);
  expect(await page.evaluate(()=>window.__lacuradaScene.meshes.filter(m=>m.metadata?.boardFace || m.metadata?.cardShadow).every(m=>m.getVerticesData('normal').every((n,i)=>i%3!==1 || n>.99)))).toBe(true);
  await page.locator('#lookField').click();await viewReady(page,'field');
  if(process.env.CAPTURE_REVIEW){
    const cdp=await page.context().newCDPSession(page),shot=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    await writeFile('.artifacts/table-effects.png',Buffer.from(shot.data,'base64'));await cdp.detach();
  }
  await page.keyboard.press('e');await idle(page);
  const history=await page.evaluate(()=>window.__lacuradaScene.metadata.cardEffects??[]);
  expect(history.filter(f=>f.kind==='strike' && f.uid===action.uid && f.airborne && f.contact && !f.cancelled)).toHaveLength(1);
  await page.waitForFunction(()=>window.__lacuradaScene.particleSystems.length===0,undefined,{timeout:10_000});
  await page.evaluate(async()=>{const p=await import('/src/preferences.ts');p.savePreferences({...p.readPreferences(),reducedMotion:true});});
  await page.waitForFunction(uid=>Math.abs(window.__lacuradaScene.getMeshByName(`Table stock:${uid}`).metadata.floatHeight-.165)<.001,action.uid);
  expect(errors).toEqual([]);
});
