import { test, expect } from '@playwright/test';
import { ready, saved, idle, layoutReady, inspectorReady, foilAligned, recordFlights, summon } from './support/browser.mjs';
import { coatingDifference } from './support/pixels.mjs';

const quadOf = locator => locator.evaluate(n=>[...n.querySelectorAll('.card-registration > i')].map(i=>{const r=i.getBoundingClientRect();return{x:r.x,y:r.y};}));
async function inspect(page,id) {
  await page.locator('#btnArchive').click();await page.locator('#archiveSearch').fill(id);await page.locator(`[data-archive-card="${id}"]`).click();
  await expect(page.locator('.card-object')).toBeVisible();await expect(page.locator('dialog .hart')).not.toHaveJSProperty('naturalWidth',0);await inspectorReady(page);
}
const uniform = page => page.locator('#foilCanvas').evaluate(n=>{const gl=n.getContext('webgl'),p=gl.getParameter(gl.CURRENT_PROGRAM);return [...gl.getUniform(p,gl.getUniformLocation(p,'u_view'))];});

test('the enlarged archive card is genuinely double-sided, rotatable, zoomable and returns to the same search', async ({page})=>{
  const errors=await ready(page),initial=await saved(page);await inspect(page,'hero_double');
  const object=page.locator('.card-object'),start=await object.boundingBox();expect(start.height).toBeGreaterThan(500);
  const stage=page.locator('.card-turntable');await stage.focus();await stage.press('ArrowRight');await expect(object).toHaveAttribute('data-ry','-2');await stage.press('ArrowUp');await expect(object).toHaveAttribute('data-rx','-15');
  await page.locator('[data-card-view="reset"]').click();await expect(object).toHaveAttribute('data-ry','-14');
  await page.locator('[data-card-view="in"]').click();await expect(page.locator('.card-zoom-value')).toHaveText('110%');await inspectorReady(page);expect((await object.boundingBox()).height).toBeGreaterThan(start.height+35);
  await page.locator('[data-card-view="reset"]').click();const r=await stage.boundingBox();await page.mouse.move(r.x+r.width*.45,r.y+r.height*.5);await page.mouse.down();await page.mouse.move(r.x+r.width*.70,r.y+r.height*.6,{steps:8});await page.mouse.up();
  expect(Number(await object.getAttribute('data-ry'))).toBeGreaterThan(15);expect(await stage.evaluate(n=>n.classList.contains('dragging'))).toBe(false);
  await page.locator('[data-card-view="back"]').click();await expect(object).toHaveAttribute('data-ry','180');await inspectorReady(page);
  expect(await object.evaluate(n=>{const r=n.getBoundingClientRect();return !!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.card-reverse');})).toBe(true);
  await expect(page.locator('dialog #foilCanvas')).toHaveAttribute('data-rendered','0');
  await page.screenshot({path:'.artifacts/table-inspector-reverse.png'});
  await page.locator('[data-card-view="front"]').click();await expect(object).toHaveAttribute('data-ry','0');
  await page.locator('[data-card-view="art"]').click();await expect(object).toHaveClass(/art-only/);await expect(page.locator('.card-obverse .card-copy')).toBeHidden();await expect(page.locator('dialog #foilCanvas')).toHaveAttribute('data-rendered','0');
  const img=page.locator('dialog .hart');expect(await img.evaluate(n=>({fit:getComputedStyle(n).objectFit,mask:getComputedStyle(n).maskImage,width:n.naturalWidth,height:n.naturalHeight}))).toEqual({fit:'contain',mask:'none',width:1024,height:1536});
  await page.screenshot({path:'.artifacts/table-original-double.png'});
  await page.locator('#backToArchive').click();await expect(page.locator('#archiveSearch')).toHaveValue('hero_double');await expect(page.locator('[data-archive-card="hero_double"]')).toBeFocused();
  await page.keyboard.press('Escape');expect(await saved(page)).toEqual(initial);expect(errors).toEqual([]);
});

test('one actual GPU microfacet coating follows the tilted stock, not the dialog, labels or old black masks',async({page})=>{
  const errors=await ready(page);await inspect(page,'hero_renaiss');
  const canvas=page.locator('dialog #foilCanvas');await expect(canvas).toHaveAttribute('data-status','ready');await expect(canvas).toHaveAttribute('data-rendered','1');await expect(page.locator('#foilCanvas')).toHaveCount(1);
  await foilAligned(page);const quad=await quadOf(page.locator('.card-obverse .hcard'));
  await canvas.evaluate(n=>n.style.visibility='hidden');const bare=await page.screenshot();await canvas.evaluate(n=>n.style.visibility='visible');const coated=await page.screenshot();
  const difference=coatingDifference(bare,coated,quad,1440);expect(difference.inside).toBeGreaterThan(150);expect(difference.outside).toBeLessThan(80);
  const a=await uniform(page),frames=Number(await canvas.getAttribute('data-frames'));
  await page.locator('.card-turntable').focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
  await expect.poll(async()=>Number(await canvas.getAttribute('data-frames'))).toBeGreaterThan(frames);
  await foilAligned(page);const b=await uniform(page);expect(Math.abs(a[0]-b[0])).toBeGreaterThan(.15);
  expect(await page.locator('.card-obverse .foil-surface').evaluate(n=>getComputedStyle(n).backgroundImage)).toBe('none');
  await page.screenshot({path:'.artifacts/table-glitter-inspection.png'});expect(errors).toEqual([]);
});

test('card selection frames the two fighting rows, cancellation is free and the paid flight ends on the projected lane',async({page})=>{
  await recordFlights(page);const errors=await ready(page,{reduced:false}),opening=await saved(page),ember=opening.combat.hand[3];
  const before=await page.locator('#board').boundingBox();await page.locator(`#hand [data-uid="${ember.uid}"]`).click();await expect(page.locator('#renderCanvas')).toHaveAttribute('data-camera-blend','1.000');
  const over=await page.locator('#board').boundingBox();expect(over.height).toBeGreaterThan(before.height+90);expect(await saved(page)).toEqual(opening);
  await page.screenshot({path:'.artifacts/table-placement-camera.png'});await page.locator('#btnCancelPlacement').click();await expect(page.locator('#renderCanvas')).toHaveAttribute('data-camera-blend','0.000');expect(await saved(page)).toEqual(opening);
  await page.evaluate(()=>{window.__slowFlight=true;});await page.locator(`#hand [data-uid="${ember.uid}"]`).click();await page.locator('[data-place="2"]').click();
  const flight=page.locator('.flight-summon');await expect(flight).toHaveCount(1);
  const deviation=phase=>flight.evaluate((n,phase)=>{const expected=JSON.parse(n.dataset[phase==='start'?'sourceQuad':'targetQuad']),actual=[...n.querySelectorAll('.card-registration > i')].map(c=>c.getBoundingClientRect());return Math.max(...actual.map((p,i)=>Math.hypot(p.x-expected[i].x,p.y-expected[i].y)));},phase);
  await flight.evaluate(n=>{const a=n.getAnimations()[0];a.pause();a.currentTime=0;});await expect.poll(()=>deviation('start')).toBeLessThan(.8);
  await flight.evaluate(n=>{const a=n.getAnimations()[0];a.currentTime=a.effect.getTiming().duration-.001;});await expect.poll(()=>deviation('end')).toBeLessThan(.8);
  await flight.evaluate(n=>{const a=n.getAnimations()[0];a.playbackRate=100;a.play();});await idle(page);
  await expect(page.locator('#renderCanvas')).toHaveAttribute('data-camera-blend','0.000');await layoutReady(page);
  const summonFlight=await page.evaluate(()=>window.__flights.find(f=>f.kind==='summon'));expect(summonFlight.targetQuad).toHaveLength(4);expect(summonFlight.frames.at(-1).transform).toContain('matrix3d(');
  await expect(page.locator('#cardFlights > *')).toHaveCount(0);await expect(page.locator('#playerLane2 .hcard')).toContainText('Уголёк');expect(errors).toEqual([]);
});

test('a browser without a second WebGL context still plays and inspects the intact matte original',async({page})=>{
  await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(this.id==='foilCanvas' && /webgl/i.test(type))return null;return original.call(this,type,...args);};});
  const errors=await ready(page),ember=(await saved(page)).combat.hand[3];await expect(page.locator('#foilCanvas')).toHaveAttribute('data-status','unavailable');await summon(page,ember.uid,1);
  await inspect(page,'hero_lookout');await expect(page.locator('dialog .hart')).toHaveJSProperty('naturalWidth',1024);await page.locator('[data-card-view="back"]').click();await expect(page.locator('.card-object')).toHaveAttribute('data-ry','180');expect(errors).toEqual([]);
});

for(const [width,height] of [[320,568],[640,360]]) test(`the inspector scrolls, clips magnified foil and retains matte exceptions at ${width}×${height}`,async({page})=>{
  await page.setViewportSize({width,height});const errors=await ready(page),initial=await saved(page);await inspect(page,'hero_duelist');
  const object=page.locator('.card-object'),canvas=page.locator('dialog #foilCanvas');
  await page.locator('[data-card-view="in"]').click();await page.locator('[data-card-view="in"]').click();await expect(page.locator('.card-zoom-value')).toHaveText('120%');await inspectorReady(page);
  // Keep only part of the enlarged card in the native dialog viewport. The
  // common GPU canvas must not spill out where CSS clips the underlying ink.
  await page.locator('dialog').evaluate(d=>{const stage=d.querySelector('.card-turntable');d.scrollTop=Math.max(0,stage.offsetTop+90);});
  await foilAligned(page);
  const geometry=await page.locator('.card-turntable').evaluate(n=>{const a=n.getBoundingClientRect(),b=n.closest('dialog').getBoundingClientRect();return {left:Math.max(0,a.left,b.left),top:Math.max(0,a.top,b.top),right:Math.min(innerWidth,a.right,b.right),bottom:Math.min(innerHeight,a.bottom,b.bottom)};});
  const quad=await quadOf(page.locator('.card-obverse .hcard'));
  await canvas.evaluate(n=>n.style.visibility='hidden');const bare=await page.screenshot();await canvas.evaluate(n=>n.style.visibility='visible');const coated=await page.screenshot();
  const difference=coatingDifference(bare,coated,quad,width,geometry);expect(difference.inside).toBeGreaterThan(50);expect(difference.outside).toBeLessThan(35);
  await page.screenshot({path:`.artifacts/table-inspector-mobile-${width}x${height}.png`});
  await page.locator('[data-card-view="back"]').click();await inspectorReady(page);await expect(canvas).toHaveAttribute('data-rendered','0');
  await page.locator('[data-card-view="art"]').click();await expect(object).toHaveClass(/art-only/);
  await page.locator('#backToArchive').click();await expect(page.locator('#archiveSearch')).toHaveValue('hero_duelist');await page.locator('#archiveSearch').fill('hero_piper');await page.locator('.archive-card').click();await inspectorReady(page);
  await expect(page.locator('.inspector-finish')).toHaveText('МАТОВЫЙ ОТПЕЧАТОК');await expect(page.locator('.card-inspector .foil-surface')).toHaveCount(0);
  await page.keyboard.press('Escape');expect(await saved(page)).toEqual(initial);expect(errors).toEqual([]);
});

test.describe('a touch-operated card',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('follows a finger, exposes the reverse and keeps close reachable after scrolling',async({page})=>{
    const errors=await ready(page),initial=await saved(page);await inspect(page,'hero_double');
    const stage=page.locator('.card-turntable'),r=await stage.boundingBox(),cdp=await page.context().newCDPSession(page);
    const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,radiusX:4,radiusY:4,force:1}]});
    await touch('touchStart',r.x+r.width*.35,r.y+r.height*.4);
    for(let i=1;i<=6;i++)await touch('touchMove',r.x+r.width*(.35+i*.045),r.y+r.height*(.4+i*.01));
    await touch('touchEnd',0,0);await expect.poll(async()=>Number(await page.locator('.card-object').getAttribute('data-ry'))).toBeGreaterThan(15);
    await page.locator('[data-card-view="back"]').tap();await inspectorReady(page);await expect(page.locator('.card-object')).toHaveAttribute('data-ry','180');
    await page.locator('dialog').evaluate(n=>{n.scrollTop=n.scrollHeight;});await expect(page.locator('[data-close-dialog]')).toBeInViewport();await page.locator('[data-close-dialog]').tap();
    await expect(page.locator('dialog')).not.toBeVisible();expect(await saved(page)).toEqual(initial);expect(errors).toEqual([]);await cdp.detach();
  });
});
