import { test, expect } from '@playwright/test';
import { SAVE_KEY, saved, ready, idle, summon, restartSeed, readTurn, firstReward, projectMesh } from './support/browser.mjs';

test('the first spread is a real local WebGL table, four opening leaves and 201 registered plates', async ({ page }) => {
  const errors = await ready(page);
  await expect(page.locator('#hand .hcard')).toHaveCount(4);
  await expect(page.locator('#deckCount')).toHaveText('08'); await expect(page.locator('#drawCount')).toHaveText('05'); await expect(page.locator('#sideCount')).toHaveText('09');
  await expect(page.locator('#scaleValue')).toHaveText('0'); await expect(page.locator('#boneCount')).toHaveText('0');
  await expect(page.locator('#queueRow .lane-unit')).toHaveCount(1); await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await page.evaluate(() => ({
    fonts:document.fonts.check('16px "UnifrakturMaguntia"') && document.fonts.check('16px "Cormorant Garamond"'),
    meshes:window.__lacuradaScene.meshes.length,
    postFilters:window.__lacuradaScene.activeCamera._postProcesses.filter(Boolean).length,
    webgl:window.__lacuradaScene.getEngine().webGLVersion,
    broken:[...document.querySelectorAll('#hand img')].some(i => !i.complete || !i.naturalWidth),
    duplicate:window.__lacuradaScene.meshes.some(m => m.metadata?.cardFace || m.metadata?.cardHit),
  }))).toMatchObject({ fonts:true, postFilters:0, broken:false, duplicate:false });
  expect((await saved(page)).version).toBe(2); expect((await saved(page)).rules).toBe('four-lanes-1');
  await expect(page.locator('.chapter-panel')).toHaveCount(0);
  await page.screenshot({ path:'.artifacts/lanes-desktop.png' }); expect(errors).toEqual([]);
});

test('free summon, reversible sacrifice planning, replacement, bell and exactly one chosen draw stay in sync', async ({ page }) => {
  const errors = await ready(page), opening = await saved(page), [huntress,,, ember] = opening.combat.hand;
  await summon(page, ember.uid, 1); await expect(page.locator('#playerLane1 .lane-unit')).toHaveAttribute('data-unit-uid', String(ember.uid));
  const before = await saved(page);
  await page.locator(`#hand [data-uid="${huntress.uid}"]`).click(); await page.locator('#playerLane1 .lane-unit').click();
  expect(await saved(page)).toEqual(before); await expect(page.locator('#playerLane1 .sacrifice-tag')).toHaveText('ЖЕРТВА');
  await page.keyboard.press('Escape'); expect(await saved(page)).toEqual(before); await expect(page.locator('.sacrifice-tag')).toHaveCount(0);
  await summon(page, huntress.uid, 1, [ember.uid]); await expect(page.locator('#boneCount')).toHaveText('1'); await expect(page.locator('#graveCount')).toHaveText('01');
  await expect(page.locator('#hand .hcard')).toHaveCount(2); await expect(page.locator('#playerLane1 .lane-unit')).toHaveAttribute('data-unit-uid', String(huntress.uid));
  await page.locator('#endTurn').click(); await idle(page);
  await expect(page.locator('#turnNumber')).toHaveText('02'); await expect(page.locator('#scaleValue')).toHaveText('+1');
  await expect(page.locator('#enemyLane1 .lane-unit')).toContainText('Дубина паломника'); await expect(page.locator('#playerLane1 .health-stat b')).toHaveText('2');
  const pending = await saved(page); expect(pending.combat.drawPending).toBe(true); await expect(page.locator('#endTurn')).toBeDisabled();
  await page.keyboard.press('e'); expect(await saved(page)).toEqual(pending);
  await page.locator('#btnDrawSide').click(); await idle(page);
  const after = await saved(page); expect(after.combat.hand.map(c => c.uid).slice(0, 2)).toEqual(pending.combat.hand.map(c => c.uid));
  expect(after.combat.sideRemaining).toBe(8); expect(after.combat.drawPile).toEqual(pending.combat.drawPile);
  await expect(page.locator('#btnDrawMain')).toBeDisabled(); await expect(page.locator('#btnDrawSide')).toBeDisabled();
  await page.keyboard.press('q'); expect(await saved(page)).toEqual(after); expect(errors).toEqual([]);
});

test('picking the seated placeholder and inspecting it with a selected card never attacks or pays a summon', async ({ page }) => {
  const errors=await ready(page),initial=await saved(page);
  const point=await projectMesh(page,'Watchful eye');await page.mouse.click(point.x,point.y);
  await expect(page.locator('#dialogTitle')).toHaveText('О тех, кто ждёт');expect(await saved(page)).toEqual(initial);await page.keyboard.press('Escape');
  await page.keyboard.press('4');await page.locator('#btnBestiary').click();
  await expect(page.locator('#dialogTitle')).toHaveText('О тех, кто ждёт');expect(await saved(page)).toEqual(initial);
  await page.keyboard.press('e');await page.keyboard.press('q');expect(await saved(page)).toEqual(initial);await page.keyboard.press('Escape');
  await expect(page.locator('#hand .hcard').last()).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>window.__lacuradaScene.meshes.filter(m=>m.metadata?.enemy).every(m=>m.metadata.placeholder===true))).toBe(true);
  expect(errors).toEqual([]);
});

test('native codex pages contain actual decks and rules, restore focus and block combat shortcuts', async ({ page }) => {
  const errors = await ready(page), initial = await saved(page);
  await page.locator('#btnBestiary').click(); await page.getByRole('tab', {name:'08'}).click(); await expect(page.locator('#bestiaryContent')).toContainText('Король Желчи');
  await page.keyboard.press('Home'); await expect(page.locator('#bestiaryContent')).toContainText('Сомнительный друг');
  await page.keyboard.press('e'); expect(await saved(page)).toEqual(initial); await page.keyboard.press('Escape'); await expect(page.locator('#btnBestiary')).toBeFocused();
  await page.locator('#btnDeck').click(); await expect(page.locator('.deck-row')).toHaveCount(8); await expect(page.locator('.dialog-intro')).toContainText('8 страниц');
  await page.keyboard.press('Escape'); await page.locator('#btnGraveyard').click(); await expect(page.locator('#dialogTitle')).toHaveText('То, что вернулось в прах'); await expect(page.locator('.empty-pile')).toBeVisible();
  await page.keyboard.press('Escape'); await page.locator('#btnHelp').click(); await expect(page.locator('#dialogTitle')).toHaveText('Цена одной жизни');
  await expect(page.locator('.help-grid')).toContainText('3 карты колоды и 1 уголёк'); await expect(page.locator('.help-grid')).toContainText('+5 чистого урона');
  await page.getByRole('button', {name:/Я ЗАПОМНЮ/}).click(); await expect(page.getByRole('dialog')).not.toBeVisible(); expect(await saved(page)).toEqual(initial); expect(errors).toEqual([]);
});

test('card settings persist, eye mode keeps stock visible, and audio remains opt-in on reload', async ({ page }) => {
  const errors = await ready(page);
  await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#btnSettings').click(); await expect(page.locator('#settingGrain,#settingRoomGrade')).toHaveCount(0);await page.locator('#settingCardSpeed').fill('1.5'); await page.locator('#settingMotion').check(); await page.locator('#settingQuality').selectOption('balanced');
  await expect(page.locator('#cardSpeedValue')).toHaveText('1,5×'); await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveClass(/reduced-motion/); await page.locator('#btnInspect').click(); await expect(page.locator('#handWrap')).toBeVisible();await expect(page.locator('.masthead')).toBeHidden();
  await page.keyboard.press('Escape'); await expect(page.locator('#handWrap')).toBeVisible(); await expect(page.locator('#btnInspect')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('m'); await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed', 'true');
  await page.reload({waitUntil:'networkidle'}); await expect(page.locator('body')).toHaveClass(/ready/); await idle(page);
  await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed', 'false'); await page.locator('#btnSettings').click();
  await expect(page.locator('#settingCardSpeed')).toHaveValue('1.5'); await expect(page.locator('#settingMotion')).toBeChecked(); await expect(page.locator('#settingQuality')).toHaveValue('balanced'); expect(errors).toEqual([]);
});

test('a real victory preserves reward rolls and a permanent campfire through reward and interlude reloads', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await ready(page); await restartSeed(page, 4242); await firstReward(page);
  const reward = await saved(page); expect(reward.kills).toBe(1); const choices = reward.rewardIds;
  await page.reload({waitUntil:'networkidle'}); await expect(page.locator('body')).toHaveClass(/ready/); await idle(page);
  expect(await saved(page)).toEqual(reward); await expect(page.locator('.reward-pick')).toHaveCount(3);
  expect(await page.locator('.reward-pick .hcard').evaluateAll(nodes => nodes.map(n => n.dataset.cardId))).toEqual(choices);
  await page.keyboard.press('Escape'); await expect(page.locator('#dialogTitle')).toHaveText('То, что осталось в пепле');
  await page.locator('#rwTrader').click(); await expect(page.locator('#dialogTitle')).toHaveText('Шкура за страницу');
  for (const [index,price] of [2,4,7].entries()) {
    await expect(page.locator(`[data-trade="${index}"] .market-price b`)).toHaveText(`${price} ЗУБОВ`);
    expect(await page.locator(`[data-trade="${index}"]`).isDisabled()).toBe(reward.teeth < price);
  }
  expect(await saved(page)).toEqual(reward); await page.locator('#backToReward').click();
  await page.locator('#rwCampfire').click(); await page.locator('[data-upgrade="0"][data-stat="health"]').click();
  await expect(page.locator('#dialogTitle')).toHaveText('Серебряное болото');
  const interlude = await saved(page); expect(interlude.stage).toBe('interlude'); expect(interlude.runDeck[0].healthBonus).toBe(2); expect(interlude.combat.hand).toEqual([]);
  await page.reload({waitUntil:'networkidle'}); await expect(page.locator('body')).toHaveClass(/ready/); await idle(page); expect(await saved(page)).toEqual(interlude);
  await page.locator('#btnContinue').click(); await idle(page); await expect(page.locator('#enemyName')).toHaveText('Ложная ведьма'); await expect(page.locator('#hand .hcard')).toHaveCount(4); expect((await saved(page)).stage).toBe('combat'); expect(errors).toEqual([]);
});

test('the scale can genuinely lose, persists its ending and replays an exact clean opening', async ({ page }) => {
  const errors = await ready(page), opening = await saved(page);
  for (let turn = 0; turn < 15 && (await saved(page)).stage === 'combat'; turn++) {
    if ((await saved(page)).combat.drawPending) { await page.locator('#btnDrawSide').click(); await idle(page); }
    await page.locator('#endTurn').click(); await idle(page);
  }
  await expect(page.locator('#dialogTitle')).toHaveText('Книга захлопнулась'); const defeat = await saved(page); expect(defeat.combat.scale).toBeLessThanOrEqual(-5); expect(defeat.stage).toBe('lost');
  await page.reload({waitUntil:'networkidle'}); await expect(page.locator('body')).toHaveClass(/ready/); await idle(page); expect(await saved(page)).toEqual(defeat);
  await page.keyboard.press('Escape'); await expect(page.locator('#dialogTitle')).toHaveText('Книга захлопнулась');
  await page.locator('#btnReplaySeed').click(); await idle(page); expect(await saved(page)).toEqual(opening); expect(errors).toEqual([]);
});

test('all eight depths can be completed through the actual lane, draw, bell and campfire buttons', async ({ page }) => {
  // Eight real encounters now include intentional deck/bell camera glances.
  // Software WebGL can exhaust the old eight-minute budget at depth VIII;
  // retain the normal per-action timeouts so a stuck control still fails fast.
  test.setTimeout(720_000);
  const errors = await ready(page); await restartSeed(page, 4242);
  for (let depth = 0; depth < 8; depth++) {
    expect((await saved(page)).depthIndex).toBe(depth);
    if ([0, 5, 6, 7].includes(depth)) await page.screenshot({path:`.artifacts/lanes-depth-${depth + 1}.png`});
    for (let turn = 0; turn < 24 && (await saved(page)).stage === 'combat'; turn++) await readTurn(page);
    const run = await saved(page); expect(run.kills, JSON.stringify(run)).toBe(depth + 1);
    if (depth === 7) break;
    await expect(page.locator('#dialogTitle')).toHaveText('То, что осталось в пепле');
    await page.locator('#rwCampfire').click(); await page.locator(`[data-upgrade="${[0, 3, 4][depth % 3]}"][data-stat="attack"]`).click();
    await page.locator('#btnContinue').click(); await idle(page);
  }
  await expect(page.locator('#dialogTitle')).toHaveText('Страница дочитана'); await expect(page.locator('.outcome-stats')).toContainText('Глубин пройдено: 8 из 8');
  expect((await saved(page)).stage).toBe('won'); const ending = await saved(page);
  await page.reload({waitUntil:'networkidle'}); await expect(page.locator('body')).toHaveClass(/ready/); await idle(page); expect(await saved(page)).toEqual(ending); expect(errors).toEqual([]);
});

test('missing WebGL presents a readable retry screen instead of a dead canvas', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) { return /webgl|experimental-webgl/i.test(type) ? null : original.call(this, type, ...args); };
  });
  await page.goto('/?legacy'); await expect(page.locator('.boot-error')).toContainText('Не удалось зажечь свет.'); await expect(page.locator('.boot-error')).toContainText('WebGL'); await expect(page.locator('#retryBoot')).toBeVisible();
});
