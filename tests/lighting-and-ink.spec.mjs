import {enterVisit} from './support/browser.mjs';
import {test,expect} from '@playwright/test';
import {handPoint,idle,layoutReady,viewReady,watchErrors} from './support/browser.mjs';

test('warm Neucha stays unframed; authored facial detail retains source pigment and the browsing card sits a little lower',async({page})=>{
  test.setTimeout(100_000);const errors=watchErrors(page);
  await page.setViewportSize({width:1200,height:864});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/',{waitUntil:'networkidle'});await enterVisit(page);const dialog=page.locator('.conversation-dialog');
  await expect(page.locator('#visitBegin')).toBeVisible({timeout:45_000});await page.evaluate(()=>document.fonts.ready);await layoutReady(page);
  await page.waitForFunction(()=>window.__lacuradaScene?.getMeshByName("Aunt and stone room — user's complete illustration")?.subMeshes?.[0]?.effect?.isReady());
  await page.locator('[data-aunt-topic="rules"]').click();await expect(dialog.locator('.type-blood')).not.toHaveCount(0);
  await expect(dialog.locator('.type-cool')).not.toHaveCount(0);await expect(dialog.locator('.type-glyph')).toHaveCount(0);
  const print=await dialog.locator('.visit-speech').evaluate(n=>{const s=getComputedStyle(n);return{colour:s.color,shadow:s.textShadow,stroke:s.webkitTextStrokeWidth};});
  expect(print.colour).toBe('rgb(251, 240, 214)');expect(print.shadow).not.toBe('none');expect(parseFloat(print.stroke)).toBeGreaterThan(0);
  expect(await dialog.evaluate(n=>getComputedStyle(n).borderTopWidth)).toBe('0px');
  const pigment=await page.evaluate(()=>{const m=window.__lacuradaScene.getMeshByName("Aunt and stone room — user's complete illustration");return m.subMeshes[0].effect.fragmentSourceCode.includes('auntPigmentMask');});expect(pigment).toBe(true);
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/retro-clash-conversation.png',timeout:30_000});
  await page.locator('#visitBegin').click();await idle(page);await viewReady(page,'seated');
  const uid=Number(await page.locator('#hand .hcard').nth(1).getAttribute('data-uid')),point=await handPoint(page,uid);
  await page.mouse.move(point.x,point.y);await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y>.91,uid);
  await expect(page.locator(`#hand [data-uid="${uid}"]`)).toHaveAttribute('aria-pressed','false');
  const pose=await page.evaluate(uid=>{const m=window.__lacuradaScene.getMeshByName(`visualNode:${uid}`);return{lift:m.position.y,scale:m.scaling.y};},uid);
  expect(pose.lift).toBeLessThan(1.08);expect(pose.scale).toBeGreaterThan(.9);
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/retro-clash-hand.png',timeout:30_000});
  expect(errors).toEqual([]);
});
