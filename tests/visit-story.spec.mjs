import {test,expect} from '@playwright/test';
import {watchErrors,clickHand} from './support/browser.mjs';
const root=page=>page.locator('.visit-story');
const saved=page=>page.evaluate(()=>window.__storyCheck.saved());
async function ready(page,query='',motion=false){
  await page.emulateMedia({reducedMotion:motion?'no-preference':'reduce'});
  await page.goto(`/tests/fixtures/story.html?${query}${motion?'&motion=1':''}`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__storyCheck?.ready);await expect(root(page)).toBeVisible();
}
async function answer(page,key='next'){
  const button=root(page).locator(`[data-story-reply="${key}"]`);await button.click();
}
async function readPart(page,choices={}){
  for(let i=0;i<40 && await root(page).isVisible();i++){
    const node=await root(page).getAttribute('data-story-node');
    const button=choices[node]?root(page).locator(`[data-story-reply="${choices[node]}"]`):root(page).locator('[data-story-reply]').first();
    await button.click();
  }
  await expect(root(page)).toBeHidden();
}
async function lose(page){
  for(let i=0;i<20 && (await saved(page)).stage==='playing';i++){
    if((await saved(page)).combat.drawPending)await page.locator('#btnDrawSide').click();
    await page.locator('#endTurn').click();
    await page.waitForFunction(()=>window.__storyCheck.saved().stage!=='playing' || document.querySelector('#hand').getAttribute('aria-busy')==='false');
  }
  expect((await saved(page)).combat.phase).toBe('lost');
}

test('Neucha speech and animated warm handwritten replies are nonmodal; playing/reloading preserves the chosen branch',async({page})=>{
  test.setTimeout(20_000);const errors=watchErrors(page);await ready(page,'',true);
  await expect(root(page)).toHaveAttribute('data-story-node','potion.question');
  expect(await page.locator('#app').evaluate(n=>n.inert)).toBe(false);await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('#endTurn')).toBeEnabled();await answer(page);await answer(page);
  await expect(root(page)).toHaveAttribute('data-story-node','potion.choice');
  expect(await root(page).locator('.response-label .type-glyph').count()).toBeGreaterThan(20);
  const ink=await root(page).evaluate(n=>{const a=getComputedStyle(n.querySelector('.visit-speech')),p=getComputedStyle(n.querySelector('.conversation-response')),f=getComputedStyle(n.querySelector('.response-label')),s=getComputedStyle(n);return{aunt:a.color,player:p.color,font:f.fontFamily,size:parseFloat(f.fontSize),background:s.backgroundColor,border:s.borderTopWidth,shadow:s.boxShadow,modal:document.body.classList.contains('modal-open'),animations:n.getAnimations({subtree:true}).length};});
  expect(ink).toMatchObject({aunt:'rgb(247, 181, 56)',background:'rgba(0, 0, 0, 0)',border:'0px',shadow:'none',modal:false});
  expect(ink.player).toBe('rgb(247, 181, 56)');expect(ink.font).toContain('Neucha');expect(ink.size).toBeGreaterThanOrEqual(25);expect(ink.animations).toBeGreaterThan(0);
  await root(page).locator('.conversation-copy').click();
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/story-dialogue-desktop.png'});
  const before=await saved(page),ember=before.combat.hand[3];await clickHand(page,ember.uid);await page.keyboard.press('a');
  await expect.poll(async()=>(await saved(page)).combat.playerBoard[0]?.uid).toBe(ember.uid);
  await expect(root(page)).toHaveAttribute('data-story-node','potion.choice');
  const played=await saved(page);await answer(page,'joke');const chosen=await saved(page);
  expect({...chosen,story:played.story}).toEqual(played);expect(chosen.story.trail.at(-1)).toEqual({at:'potion.choice',reply:'joke'});
  await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>window.__storyCheck?.ready);
  await expect(root(page)).toHaveAttribute('data-story-node','potion.liar');expect(await saved(page)).toEqual(chosen);
  await page.locator('#btnHelp').click();await expect(root(page)).toBeHidden();expect(await saved(page)).toEqual(chosen);
  await page.keyboard.press('Escape');await expect(root(page)).toHaveAttribute('data-story-node','potion.liar');await expect(root(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test('a fast loss waits for its unread story, including across the main menu, and cannot reset past it',async({page})=>{
  test.setTimeout(15_000);const errors=watchErrors(page);await ready(page,'outcome=lost');const lost=await saved(page);
  expect(lost.stage).toBe('between');expect(lost.losses).toBe(1);await expect(page.locator('#visitNext')).toHaveCount(0);
  await page.locator('#btnMainMenu').click();await page.locator('#newGame').click();
  await expect(page.locator('#frontNewGameTitle')).toHaveText('Дослушаем тётю.');await expect(page.locator('#confirmNewGame')).toHaveCount(0);expect(await saved(page)).toEqual(lost);
  await page.locator('#resumeGift').click();await expect(root(page)).toHaveAttribute('data-story-part','1');
  await readPart(page);await expect(page.locator('#visitNext')).toBeVisible();expect((await saved(page)).losses).toBe(1);
  await page.locator('#visitNext').click();await expect(root(page)).toHaveAttribute('data-story-node','persistence');
  expect((await saved(page)).round).toBe(2);expect(errors).toEqual([]);
});

test('three outcomes form day one; all three parts play in order and the next day does not repeat the authored plot',async({page})=>{
  test.setTimeout(25_000);const errors=watchErrors(page);await ready(page,'outcome=lost');
  await readPart(page);await page.locator('#visitNext').click();await expect(root(page)).toHaveAttribute('data-story-part','2');
  await readPart(page,{'cards-on-table':'necessary','secrets':'eighteen','age.eighteen':'twins'});await lose(page);
  await expect(page.locator('#visitNext')).toBeVisible();await page.locator('#visitNext').click();await expect(root(page)).toHaveAttribute('data-story-node','family.deflection');
  const before=await saved(page);await readPart(page,{'family.age':'hundred','years.cold':'thousand','years.three-hundred':'my-age'});
  expect((await saved(page)).combat).toEqual(before.combat);await lose(page);
  await expect(page.locator('.visit-day-end')).toContainText('День 1 завершён');await expect(page.locator('#visitNext')).toContainText('день 2');
  const dayOne=await saved(page);expect([dayOne.wins,dayOne.losses,dayOne.round]).toEqual([0,3,3]);
  await page.locator('#visitNext').click();const next=await saved(page);expect(next.round).toBe(4);expect(next.owned).toEqual(dayOne.owned);expect(next.story).toEqual(dayOne.story);
  await expect(page.locator('#depthLine')).toHaveText('ДЕНЬ 2');await expect(page.locator('#depthCount')).toHaveText('ПАРТИЯ 1 / 3');await expect(root(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test('the longest reply is complete WITHOUT scrolling or arrows and gets out of the way for a close-up field',async({page})=>{
  test.setTimeout(20_000);const errors=watchErrors(page);await page.setViewportSize({width:390,height:844});await ready(page,'part=3');
  for(let i=0;i<20 && await root(page).getAttribute('data-story-node')!=='mages.lifespan';i++)await root(page).locator('[data-story-reply]').first().click();
  await expect(root(page)).toHaveAttribute('data-story-node','mages.lifespan');
  const long=root(page).locator('[data-story-reply="ordinary-mages"]');await expect(long).toContainText('сто двадцать');await expect(long).toContainText('Так просто не бывает.');
  await expect(long.locator('.type-glyph')).toHaveCount(0);expect(await long.locator('.response-label').evaluate(n=>parseFloat(getComputedStyle(n).fontSize))).toBeGreaterThanOrEqual(25);
  const paragraph=await root(page).evaluate(n=>{const r=n.getBoundingClientRect(),reply=n.querySelector('[data-story-reply]').getBoundingClientRect();return{height:n.clientHeight,scroll:n.scrollHeight,x:r.x,right:r.right,bottom:r.bottom,replyBottom:reply.bottom,overflow:getComputedStyle(n).overflowY};});
  expect(paragraph.x).toBeGreaterThanOrEqual(0);expect(paragraph.right).toBeLessThanOrEqual(390);expect(paragraph.bottom).toBeLessThan(844);expect(paragraph.replyBottom).toBeLessThan(844);
  expect(paragraph.scroll).toBeLessThanOrEqual(paragraph.height+1);expect(paragraph.overflow).toBe('visible');
  await expect(root(page).locator('[data-story-scroll],.story-more,.story-words')).toHaveCount(0);
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/story-dialogue-narrow.png'});
  await page.locator('#lookField').click();
  await expect(root(page)).toBeHidden();
  await expect(page.locator('#lookSeated')).toContainText('ПРОДОЛЖИТЬ РАЗГОВОР');
  await page.locator('#lookSeated').click();await expect(root(page)).toBeVisible();await expect(root(page)).toHaveAttribute('data-story-node','mages.lifespan');
  await answer(page,'ordinary-mages');await expect(root(page)).toHaveAttribute('data-story-node','mages.family');expect(errors).toEqual([]);
});
