import {enterVisit} from './support/browser.mjs';
import {test,expect} from '@playwright/test';
import {handPoint,idle,layoutReady,viewReady,watchErrors} from './support/browser.mjs';
const KEY='lacurada.aunt-visit.v1';
async function entry(page,{reduced=true}={}){
  const errors=watchErrors(page);await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});await page.goto('/',{waitUntil:'networkidle'});await enterVisit(page);
  await expect(page.locator('#visitBegin')).toBeVisible({timeout:90_000});await idle(page);await layoutReady(page);return errors;
}

test('quiet table: authored aunt, modest hover, marks on the actual sacrifice, cancellation and no automatic guide panels',async({page})=>{
  test.setTimeout(150_000);const errors=await entry(page,{reduced:false}),dialog=page.locator('.conversation-dialog');
  await expect(dialog.locator('.type-glyph').first()).toBeVisible();await dialog.locator('[data-finish-reveal]').click();
  expect(await dialog.evaluate(n=>getComputedStyle(n).borderTopWidth)).toBe('0px');
  await expect(dialog.locator('.response-number,.conversation-ornament')).toHaveCount(0);
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/aunt-rework-conversation.png',timeout:45_000});
  await page.locator('#visitBegin').click();await idle(page);await viewReady(page,'seated');
  await expect(page.locator('.aunt-line')).toContainText('уголька');
  const s=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY),uid=s.combat.hand[0].uid,card=page.locator(`#hand [data-uid="${uid}"]`);
  const point=await handPoint(page,uid);await page.mouse.move(point.x,point.y);
  await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y>.91,uid);
  const lift=await page.evaluate(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y,uid);expect(lift).toBeLessThan(1.6);
  await expect(card).toHaveAttribute('aria-pressed','false');await expect(card).toHaveAttribute('data-hand-state','browsing');await expect(page.locator('#tooltip')).toBeHidden();
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/aunt-rework-hover.png',timeout:45_000});
  await page.locator('#btnBrand').hover();await page.keyboard.press('4');await viewReady(page,'field');await page.keyboard.press('a');await idle(page);await viewReady(page,'seated');
  await page.keyboard.press('1');await viewReady(page,'field');await expect(card).toHaveAttribute('aria-pressed','true');await expect(card).toHaveAttribute('data-hand-state','selected');
  await page.waitForFunction(()=>window.__lacuradaScene.meshes.some(m=>m.metadata?.sacrifice?.state==='available'));
  await page.locator('#playerRow .lane-unit').click();
  await page.waitForFunction(()=>window.__lacuradaScene.meshes.some(m=>m.metadata?.sacrifice?.state==='marked'));
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/aunt-rework-sacrifice.png',timeout:45_000});
  await expect(page.locator('#tooltip')).toBeHidden();await expect(page.locator('.card-guide')).toHaveCount(0);
  await page.keyboard.press('Backspace');await viewReady(page,'seated');expect(await page.evaluate(()=>window.__lacuradaScene.meshes.filter(m=>m.metadata?.sacrifice).length)).toBe(0);
  await expect(card).toHaveAttribute('aria-pressed','false');
  await page.locator('#btnBestiary').click();await page.locator('[data-aunt-topic="rules"]').click();await expect(dialog.locator('.visit-speech')).toContainText('книжке');await expect(dialog).not.toHaveAttribute('data-responding','true');
  await page.waitForFunction(()=>window.__lacuradaScene.metadata.auntExpression==='explain');
  await page.setViewportSize({width:390,height:844});await layoutReady(page);await page.locator('[data-finish-reveal]').click();
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/aunt-rework-mobile.png',timeout:45_000});expect(errors).toEqual([]);
});

test('the complete spoken sentence is immediately accessible and reduced motion disables letter reveals',async({page})=>{
  const errors=await entry(page),dialog=page.locator('.conversation-dialog');await expect(dialog).toHaveAttribute('data-reveal','complete');await expect(dialog.locator('.type-glyph')).toHaveCount(0);
  await page.locator('[data-aunt-topic="rules"]').click();await expect(dialog.locator('.visit-speech')).toContainText('жертву прямо на столе');
  await page.locator('#visitBegin').focus();await page.keyboard.press('Enter');await idle(page);await expect(page.locator('#hand .hcard')).toHaveCount(4);expect(errors).toEqual([]);
});

test('the book holds the rules; independent music and material-effect levels persist',async({page})=>{
  const errors=await entry(page);await page.locator('#visitBegin').click();await idle(page);
  await page.locator('#btnHelp').click();await expect(page.locator('.visit-rules')).toContainText('Перечёркнутая капля');await page.keyboard.press('Escape');
  await page.locator('#btnSettings').click();await page.locator('#settingMusicLevel').fill('0');await page.locator('#settingEffectsLevel').fill('25');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('lacurada.sound-mix.v1')))).toEqual({music:0,effects:.25});expect(errors).toEqual([]);
});
