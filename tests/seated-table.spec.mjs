import { test, expect } from '@playwright/test';
import { ready, saved, idle, viewReady, layoutReady, recordFlights, clickHand } from './support/browser.mjs';

const world=page=>page.evaluate(()=>{
  const s=window.__lacuradaScene,m=s.getMeshByName('Walnut top — rounded corners, worn bevel and ogee edge');m.computeWorldMatrix(true);
  return {table:[...m.getWorldMatrix().m],eye:s.activeCamera.position.asArray(),board:document.querySelector('#board').getBoundingClientRect().toJSON()};
});

test('central pointer motion never moves the table; edge glances expose real adjacent decks and replace the near row with the queue',async({page})=>{
  const errors=await ready(page,{reduced:false}),initial=await saved(page),before=await world(page),{width,height}=page.viewportSize();
  for(const[x,y]of[[.35,.4],[.65,.4],[.6,.6],[.45,.5]])await page.mouse.move(width*x,height*y,{steps:5});
  await layoutReady(page);const middle=await world(page);expect(middle.table).toEqual(before.table);expect(middle.eye).toEqual(before.eye);
  expect(Math.abs(middle.board.x-before.board.x)+Math.abs(middle.board.y-before.board.y)).toBeLessThan(3);await expect(page.locator('#renderCanvas')).toHaveAttribute('data-view','seated');
  await page.mouse.move(width*.96,height*.60);await viewReady(page,'decks');const decks=await world(page);expect(decks.table).toEqual(before.table);expect(decks.eye).toEqual(before.eye);
  for(const id of['#btnDrawMain','#btnDrawSide']){const r=await page.locator(id).boundingBox();expect(r.x).toBeGreaterThan(0);expect(r.x+r.width).toBeLessThan(width);expect(r.y).toBeGreaterThan(0);expect(r.y+r.height).toBeLessThan(height);}
  await page.screenshot({path:'.artifacts/seated-decks-final.png'});
  await page.mouse.move(width*.3,height*.55);await viewReady(page,'seated');await page.locator('#lookField').click();await viewReady(page,'field');
  const field=await world(page),fieldQueue=(await page.locator('#queueRow').boundingBox()).y;
  await page.mouse.move(width*.45,height*.14);await viewReady(page,'queue');const queue=await world(page);
  expect(queue.table).toEqual(before.table);expect(queue.eye).toEqual(field.eye);expect((await page.locator('#queueRow').boundingBox()).y-fieldQueue).toBeGreaterThan(200);expect((await page.locator('#playerRow').boundingBox()).y).toBeGreaterThan(height-15);
  await page.screenshot({path:'.artifacts/seated-upward-final.png'});await page.mouse.move(width*.47,height*.73);await viewReady(page,'field');
  await page.locator('#lookBalance').click();await viewReady(page,'balance');await expect(page.locator('#endTurn')).toBeInViewport();expect((await world(page)).table).toEqual(before.table);
  expect(await saved(page)).toEqual(initial);await expect(page.locator('#foilCanvas')).toHaveAttribute('data-rendered','0');expect(errors).toEqual([]);
});

test.describe('touch-only seat',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('plays and sacrifices with a finger, draws from the right and restores without replaying the hand',async({page})=>{
    await recordFlights(page);const errors=await ready(page,{reduced:false}),[huntress,,,ember]=(await saved(page)).combat.hand;
    expect(await page.evaluate(()=>matchMedia('(hover: none)').matches)).toBe(true);
    const tapSummon=async(uid,sacrifices=[])=>{
      await clickHand(page,uid,{touch:true});await viewReady(page,'field');for(const id of sacrifices)await page.locator(`[data-unit-uid="${id}"]`).tap();await page.locator('[data-place="1"]').tap();await idle(page);await viewReady(page,'seated');
    };
    await tapSummon(ember.uid);await tapSummon(huntress.uid,[ember.uid]);await expect(page.locator('#boneCount')).toHaveText('1');
    await page.locator('#lookBalance').tap();await viewReady(page,'balance');await page.locator('#endTurn').tap();await idle(page);await viewReady(page,'decks');await page.locator('#btnDrawSide').tap();await idle(page);await viewReady(page,'seated');
    const committed=await saved(page);expect(committed.combat.turn).toBe(2);expect(committed.combat.hand).toHaveLength(3);expect(committed.combat.sideRemaining).toBe(8);
    expect(await page.evaluate(()=>window.__flights.filter(f=>f.kind==='summon').length)).toBe(2);expect(await page.evaluate(()=>window.__flights.some(f=>f.kind==='sacrifice'))).toBe(true);expect(Number(await page.locator('#renderCanvas').getAttribute('data-landings'))).toBeGreaterThanOrEqual(2);
    await page.screenshot({path:'.artifacts/seated-touch-final.png'});await page.reload({waitUntil:'networkidle'});await expect(page.locator('body')).toHaveClass(/ready/);await idle(page);await layoutReady(page);
    expect(await saved(page)).toEqual(committed);expect(await page.evaluate(()=>window.__flights.filter(f=>f.kind==='deal'))).toEqual([]);expect(await page.evaluate(()=>scrollY)).toBe(0);await expect(page.locator('#cardFlights > *')).toHaveCount(0);expect(errors).toEqual([]);
  });
});
