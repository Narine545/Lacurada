import {test,expect} from '@playwright/test';
import {createRequire} from 'node:module';
import {watchErrors} from './support/browser.mjs';
const {PNG}=createRequire(import.meta.url)('playwright-core/lib/utilsBundle');

test('source-neutral card materials remain independent of room exposure, with no screen filter or stock mask',async({page})=>{
  test.setTimeout(20_000);const errors=watchErrors(page);await page.setViewportSize({width:800,height:600});
  await page.goto('/tests/fixtures/card-colour.html',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__colourCheck?.ready);
  const cdp=await page.context().newCDPSession(page),capture=async()=>PNG.sync.read(Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
  await page.evaluate(()=>window.__colourCheck.exposure(1.18));const before=await capture();
  await page.evaluate(()=>window.__colourCheck.exposure(2.4));const after=await capture();
  const average=(x0,x1)=>{let sum=0,count=0;for(let y=160;y<430;y++)for(let x=x0;x<x1;x++){const i=(y*800+x)*4;for(let c=0;c<3;c++){sum+=Math.abs(before.data[i+c]-after.data[i+c]);count++;}}return sum/count;};
  expect(average(165,330)).toBeLessThan(.01);expect(average(470,635)).toBeGreaterThan(5);
  expect(await page.evaluate(()=>window.__colourCheck.scene.activeCamera._postProcesses.filter(Boolean).length)).toBe(0);
  expect(await page.evaluate(()=>window.__colourCheck.scene.customRenderTargets.length)).toBe(0);
  expect(errors).toEqual([]);await cdp.detach();
});
