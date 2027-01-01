import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {clickHand,idle,viewReady,watchErrors} from './support/browser.mjs';

test.use({trace:'off'});
const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('lacurada.aunt-visit.v1')));
test('the real table keeps cards playable with the eye, has local contacts and physical left-edge resources',async({page})=>{
  test.setTimeout(65_000);const errors=watchErrors(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  // A lawful fresh match, with an unanswered authored choice; not a fabricated
  // screenshot state or a replacement for visual approval of the full table.
  await page.goto('/tests/fixtures/story.html',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__storyCheck?.ready);
  await page.evaluate(async()=>{
    const {VisitSession,writeVisit}=await import('/src/game/visitSession.ts'),{savePreferences}=await import('/src/preferences.ts');
    const visit=new VisitSession(4242);visit.begin();visit.advanceStory('potion.question','next');visit.advanceStory('potion.rhetorical','next');writeVisit(visit.snapshot());
    localStorage.setItem('lacurada.morana-prologue.v1','seen');localStorage.setItem('lacurada.aunt-introduction.v1',JSON.stringify({complete:true}));
    savePreferences({quality:'balanced',cardSpeed:1,reducedMotion:true});
  });
  await page.goto('/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__lacuradaScene?.isReady() && document.querySelector('#hand'),undefined,{timeout:25_000});await page.evaluate(()=>{const e=window.__lacuradaScene.getEngine();e.setHardwareScalingLevel(1.6);e.resize();});await page.locator('#startVisit').click();
  if(await page.locator('#skipPrologue').isVisible())await page.locator('#skipPrologue').click();
  await page.waitForFunction(()=>document.body.classList.contains('ready'),undefined,{timeout:35_000});await idle(page);
  await page.waitForFunction(()=>[...document.querySelectorAll('#hand [data-uid]')].every(n=>n.dataset.textureReady==='true'));
  await expect(page.locator('.visit-story')).toHaveAttribute('data-story-node','potion.choice');
  const before=await saved(page),ember=before.combat.hand.find(c=>c.defId==='ember'),huntress=before.combat.hand.find(c=>c.defId==='hero_huntress');
  const voices=await page.evaluate(()=>({speech:getComputedStyle(document.querySelector('.visit-speech')).color,reply:getComputedStyle(document.querySelector('.response-label')).color,replyFont:getComputedStyle(document.querySelector('.response-label')).fontFamily,
    filter:window.__lacuradaScene.activeCamera._postProcesses.filter(Boolean).map(p=>p.name),mask:window.__lacuradaScene.customRenderTargets.map(t=>t.name)}));
  expect(voices.speech).not.toBe(voices.reply);expect(voices.replyFont).toContain('Pangolin');expect(voices.filter).toEqual([]);expect(voices.mask.some(n=>/stock|pigment bypass|grade/i.test(n))).toBe(false);
  const capture=async name=>{
    if(!process.env.CAPTURE_REVIEW)return;
    await page.evaluate(()=>{const e=window.__lacuradaScene.getEngine();window.__reviewLoops=[...e._activeRenderLoops];e.stopRenderLoop();});
    const cdp=await page.context().newCDPSession(page);
    try{const shot=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(`.artifacts/${name}.png`,Buffer.from(shot.data,'base64'));}
    finally{await cdp.detach();await page.evaluate(()=>{const e=window.__lacuradaScene.getEngine();for(const loop of window.__reviewLoops)e.runRenderLoop(loop);delete window.__reviewLoops;});}
  };
  await capture('table-role-colours');
  await page.locator('#btnInspect').click();await expect(page.locator('body')).toHaveClass(/inspecting/);
  expect(await page.evaluate(uid=>{const m=window.__lacuradaScene.getMeshByName(`visualNode:${uid}`);return m.isEnabled() && m.isVisible;},ember.uid)).toBe(true);
  await clickHand(page,ember.uid);await viewReady(page,'field');await page.locator('[data-place="0"]').click();await idle(page);
  expect((await saved(page)).combat.playerBoard[0]?.uid).toBe(ember.uid);
  await clickHand(page,huntress.uid);await viewReady(page,'field');await page.locator(`[data-unit-uid="${ember.uid}"]`).click();await page.locator('[data-place="1"]').click();await idle(page);await viewReady(page,'seated');
  await expect(page.locator('body')).toHaveClass(/inspecting/);await expect(page.locator('#boneCount')).toHaveText('1');await expect(page.locator('#graveCount')).toHaveText('01');
  expect((await saved(page)).story).toEqual(before.story);await capture('table-eye-cards');
  await page.locator('#btnInspect').click();await page.locator('#lookBalance').click();await viewReady(page,'balance');
  const geometry=await page.evaluate(()=>{
    const scene=window.__lacuradaScene,wood=scene.getMaterialByName('Hand-rubbed walnut, satin not plastic'),ao=wood.pluginManager.getPlugin('Walnut only — local contact occlusion');
    return {resources:scene.metadata.tableResources,bones:scene.meshes.filter(m=>m.metadata?.physicalResource==='bone' && m.isEnabled()).length,
      ash:scene.meshes.find(m=>m.metadata?.physicalResource==='ash').isEnabled(),hollow:scene.meshes.some(m=>m.metadata?.physicalResource==='ash-dish' && m.metadata.hollow),
      paperContacts:ao.papers.length,roundContacts:ao.rounds.length,shader:wood.getEffect().fragmentSourceCode.includes('paperOcclusion')};
  });
  expect(geometry).toMatchObject({resources:{bones:1,ash:1,leftEdge:true},bones:1,ash:true,hollow:true,roundContacts:4,shader:true});expect(geometry.paperContacts).toBeGreaterThanOrEqual(3);
  await capture('table-left-resources');
  expect(errors).toEqual([]);
});
