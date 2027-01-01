import {test,expect} from '@playwright/test';
import {watchErrors} from './support/browser.mjs';
const saved=page=>page.evaluate(()=>window.__menuCheck.saved());
async function ready(page,stage='playing'){
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(`/tests/fixtures/menu.html?stage=${stage}`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__menuCheck?.ready);
}
async function hitTarget(page,selector){
  const rect=await page.locator(selector).boundingBox();expect(rect).not.toBeNull();
  expect(rect.x).toBeGreaterThanOrEqual(0);expect(rect.y).toBeGreaterThanOrEqual(0);
  expect(rect.x+rect.width).toBeLessThanOrEqual(page.viewportSize().width+1);
  expect(await page.locator(selector).evaluate(n=>{const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);
}

test('visible menu at desktop and narrow widths, harmless cancel and an explicit collection-preserving new game',async({page})=>{
  test.setTimeout(20_000);const errors=watchErrors(page);await ready(page);const before=await saved(page);
  for(const width of[1440,390,320]){
    await page.setViewportSize({width,height:width<500?844:900});
    await expect(page.locator('#btnMainMenu')).toHaveText('Меню');await hitTarget(page,'#btnMainMenu');
    await page.locator('#btnMainMenu').click();await expect(page.locator('#startVisit')).toContainText('Вернуться за стол');
    expect(await page.locator('#app').evaluate(n=>n.inert)).toBe(true);expect(await saved(page)).toEqual(before);
    await page.locator('#newGame').click();await expect(page.locator('#frontNewGameTitle')).toHaveText('Начать новую игру?');
    await expect(page.locator('.front-confirm-copy')).toContainText('Сюжет и обучение начнутся с первого дня. Альбом, полученные подарки, состав колоды и общий счёт побед останутся');
    await expect(page.locator('#cancelNewGame')).toBeFocused();
    await page.keyboard.press('Escape');expect(await saved(page)).toEqual(before);
    await page.locator('#startVisit').click();await expect(page.locator('#frontDoor')).toBeHidden();
  }
  await page.locator('#btnMainMenu').click();await page.locator('#newGame').click();await page.locator('#cancelNewGame').click();
  expect(await saved(page)).toEqual(before);expect(await page.evaluate(()=>window.__menuCheck.newGames)).toBe(0);
  await page.locator('#newGame').click();await page.locator('#confirmNewGame').click();await expect(page.locator('#frontDoor')).toBeHidden();
  const fresh=await saved(page);expect(fresh.seed).toBe(777);expect(fresh.owned).toEqual(before.owned);expect(fresh.deck).toEqual(before.deck);
  expect([fresh.wins,fresh.losses]).toEqual([before.wins,before.losses]);expect(fresh.combat.hand).toHaveLength(4);
  expect(before.story.trail.length).toBeGreaterThan(0);expect(fresh.story).toEqual({version:1,firstRound:fresh.round,trail:[]});
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('lacurada.aunt-introduction.v1')))).toEqual({complete:false,seen:['ember']});
  expect(await page.evaluate(()=>window.__menuCheck.newGames)).toBe(1);
  expect(await page.evaluate(()=>localStorage.getItem('lacurada.descent.v1'))).toBe('archived descent');
  if(process.env.CAPTURE_REVIEW)await page.screenshot({path:'.artifacts/menu-button-narrow.png'});
  expect(errors).toEqual([]);
});

test('the welcome conversation has its own usable text-labelled exit in the native modal layer',async({page})=>{
  test.setTimeout(15_000);const errors=watchErrors(page);await ready(page,'welcome');
  await page.setViewportSize({width:390,height:844});await expect(page.locator('#visitBegin')).toBeVisible();
  expect(await page.evaluate(()=>window.__menuCheck.expression)).toBe('talk');
  const before=await saved(page);await hitTarget(page,'#codexDialog [data-main-menu]');
  await page.locator('#codexDialog [data-main-menu]').click();await expect(page.locator('#startVisit')).toBeVisible();
  expect(await saved(page)).toEqual(before);await page.locator('#startVisit').click();
  await expect(page.locator('#visitBegin')).toBeVisible();expect(await saved(page)).toEqual(before);expect(errors).toEqual([]);
});

test('gift-screen exit preserves the exact pending offer; new game asks the player to claim it first',async({page})=>{
  test.setTimeout(20_000);const errors=watchErrors(page);await ready(page,'gift');
  const won=await saved(page);expect(won.stage).toBe('gift');
  await page.locator('#codexDialog [data-main-menu]').click();await page.locator('#newGame').click();
  await expect(page.locator('#frontNewGameTitle')).toHaveText('Сначала — твоя карта.');await expect(page.locator('#confirmNewGame')).toHaveCount(0);
  expect(await saved(page)).toEqual(won);await page.locator('#resumeGift').click();await expect(page.locator('.visit-gift')).toHaveCount(won.offered.length);
  expect(await page.locator('[data-gift]').evaluateAll(nodes=>nodes.map(n=>n.dataset.gift))).toEqual(won.offered);
  await page.locator(`[data-gift="${won.offered[1]}"]`).click();const claimed=await saved(page);
  expect(claimed.owned).toEqual([...won.owned,won.offered[1]]);
  await page.locator('#codexDialog [data-main-menu]').click();await page.locator('#newGame').click();await page.locator('#confirmNewGame').click();
  await expect(page.locator('#frontDoor')).toBeHidden();const fresh=await saved(page);
  expect(fresh.stage).toBe('playing');expect(fresh.owned).toEqual(claimed.owned);expect(fresh.deck).toEqual(claimed.deck);expect(fresh.wins).toBe(won.wins);
  expect(errors).toEqual([]);
});

test('new expressions follow the labelled dialogue meaning without changing the match',async({page})=>{
  test.setTimeout(15_000);const errors=watchErrors(page);await ready(page);const before=await saved(page);
  const pose=()=>page.evaluate(()=>window.__menuCheck.expression);
  await page.locator('#btnBestiary').click();expect(await pose()).toBe('crossedTalk');
  for(const[topic,expression]of[['cards','dreamy'],['candles','relaxed'],['rules','explain']]){
    await page.locator(`[data-aunt-topic="${topic}"]`).click();
    await expect.poll(pose).toBe(expression);expect(await saved(page)).toEqual(before);
  }
  await page.locator('#codexDialog [data-close-dialog]').click();await expect.poll(pose).toBe('crossed');
  expect(errors).toEqual([]);
});

test('a legally lost match uses the authored quiet amusement, not a random pose',async({page})=>{
  test.setTimeout(15_000);const errors=watchErrors(page);await ready(page,'lost');
  expect(await page.evaluate(()=>window.__menuCheck.expression)).toBe('amused');
  expect((await saved(page)).combat.phase).toBe('lost');expect(errors).toEqual([]);
});
