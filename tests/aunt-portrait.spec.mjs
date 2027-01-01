import {test,expect} from '@playwright/test';
import {createRequire} from 'node:module';
import {watchErrors} from './support/browser.mjs';
const {PNG}=createRequire(import.meta.url)('playwright-core/lib/utilsBundle');

test('all twelve authored poses decode on demand in a bounded cache and retain the registered geometry',async({page})=>{
  test.setTimeout(30_000);const errors=watchErrors(page);
  await page.setViewportSize({width:1200,height:670});
  await page.goto('/tests/fixtures/aunt-portrait.html',{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__portraitCheck?.ready);
  const geometry=await page.evaluate(()=>window.__portraitCheck.scene.getMeshByName("Aunt and stone room — user's complete illustration").getVerticesData('position'));
  const poses=await page.evaluate(()=>Object.keys(window.__portraitCheck.poses));expect(poses).toHaveLength(12);
  expect(await page.evaluate(()=>window.__portraitCheck.scene.textures.filter(t=>t.url?.endsWith('.webp')).length)).toBe(1);
  for(const pose of poses){
    await page.evaluate(pose=>window.__portraitCheck.pose(pose),pose);
    const frame=await page.evaluate(pose=>{const f=window.__portraitCheck,t=f.scene.textures.find(t=>t.url===f.poses[pose]);return{size:t.getSize(),uScale:t.uScale,vScale:t.vScale,vOffset:t.vOffset};},pose);
    if(pose==='crossed'){
      expect(frame.size).toEqual({width:2096,height:1184});expect(frame.uScale).toBe(1);
      expect(frame.size.width*frame.uScale/(frame.size.height*frame.vScale)).toBeCloseTo(2752/1536,10);
      expect((1-frame.vOffset-frame.vScale)*frame.size.height).toBeCloseTo(5,10);
    }else{expect(frame.size).toEqual({width:2752,height:1536});expect(frame.uScale).toBe(1);expect(frame.vScale).toBe(1);}
    expect(await page.evaluate(()=>window.__portraitCheck.scene.metadata.auntExpression)).toBe(pose);
    expect(await page.evaluate(()=>window.__portraitCheck.scene.getMeshByName("Aunt and stone room — user's complete illustration").getVerticesData('position'))).toEqual(geometry);
    expect(await page.evaluate(()=>window.__portraitCheck.scene.textures.filter(t=>t.url?.endsWith('.webp')).length)).toBeLessThanOrEqual(4);
  }
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/morana-original-colour.png'});
  await page.evaluate(()=>window.__portraitCheck.pose('crossedTalk',false));await page.evaluate(()=>{for(let i=0;i<6;i++)window.__portraitCheck.tick();});
  await page.evaluate(()=>window.__portraitCheck.pose('dreamy',false));
  expect(await page.evaluate(()=>window.__portraitCheck.scene.metadata.auntExpression)).toBe('crossedTalk');
  await page.evaluate(()=>{for(let i=0;i<35;i++)window.__portraitCheck.tick();});
  expect(await page.evaluate(()=>window.__portraitCheck.scene.metadata.auntExpression)).toBe('dreamy');
  expect(await page.evaluate(()=>window.__portraitCheck.scene.getMeshByName("Aunt's authored expressions").isVisible)).toBe(false);
  expect(errors).toEqual([]);
});

test('the aunt matches source pigment without lifting the dark room',async({page})=>{
  test.setTimeout(25_000);const errors=watchErrors(page);await page.setViewportSize({width:1200,height:670});
  await page.goto('/tests/fixtures/aunt-portrait.html?grade',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__portraitCheck?.ready);
  await page.evaluate(()=>window.__portraitCheck.pose('crossedReply'));
  const samples=await page.evaluate(()=>window.__portraitCheck.sourceSamples('crossedReply',[.465,.125,.552,.27]));
  const cdp=await page.context().newCDPSession(page);
  const capture=async()=>{const shot=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});return{buffer:Buffer.from(shot.data,'base64'),pixels:PNG.sync.read(Buffer.from(shot.data,'base64'))};};
  await page.evaluate(()=>window.__portraitCheck.correction(false));const graded=await capture();
  await page.evaluate(()=>window.__portraitCheck.correction(true));const original=await capture();
  const error=png=>samples.reduce((sum,p)=>sum+p.rgb.reduce((n,c,i)=>n+Math.abs(c-png.data[(p.y*png.width+p.x)*4+i]),0),0)/(samples.length*3);
  const before=error(graded.pixels),after=error(original.pixels);let room=0,count=0;
  for(let y=70;y<500;y+=2)for(let x=40;x<220;x+=2){const i=(y*1200+x)*4;for(let c=0;c<3;c++){room+=Math.abs(graded.pixels.data[i+c]-original.pixels.data[i+c]);count++;}}
  console.log('Original portrait RGB error / outside-room change:',{before,after,room:room/count});
  expect(after).toBeLessThan(5);expect(after).toBeLessThan(before*.4);expect(room/count).toBeLessThan(.01);
  if(process.env.CAPTURE_REVIEW){const {writeFile}=await import('node:fs/promises');await writeFile('.artifacts/morana-room-colour.png',original.buffer);await writeFile('.artifacts/morana-room-graded-reference.png',graded.buffer);}
  // The colour-protection mask must dissolve too, not jump to the target
  // profile while its picture is still only half visible.
  await page.evaluate(()=>window.__portraitCheck.pose('crossedTalk',false));
  await page.evaluate(()=>{for(let i=0;i<7;i++)window.__portraitCheck.tick();});
  const blend=await page.evaluate(()=>window.__portraitCheck.scene.getMaterialByName("Aunt expression — quiet crossfade").alpha);
  expect(blend).toBeGreaterThan(.3);expect(blend).toBeLessThan(.7);
  const target=await page.evaluate(()=>window.__portraitCheck.sourceSamples('crossedTalk',[.465,.125,.552,.27]));
  const midpoint=await capture();
  const midpointError=samples.reduce((sum,p,j)=>sum+p.rgb.reduce((n,c,i)=>n+Math.abs(c*(1-blend)+target[j].rgb[i]*blend-midpoint.pixels.data[(p.y*1200+p.x)*4+i]),0),0)/(samples.length*3);
  console.log('Crossfade original-colour RGB error:',midpointError);expect(midpointError).toBeLessThan(5);
  expect(errors).toEqual([]);await cdp.detach();
});
