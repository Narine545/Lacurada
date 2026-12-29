import { test, expect } from '@playwright/test';
import { SAVE_KEY, saved, ready, idle, summon, recordFlights } from './support/browser.mjs';

test('four leaves visibly deal from the two real right-hand stacks after loading, into one physical hand', async ({ page }) => {
  await recordFlights(page); const errors = await ready(page, {reduced:false});
  const deals = await page.evaluate(() => window.__flights.filter(f => f.kind === 'deal'));
  expect(deals).toHaveLength(4); expect(deals.map(f => f.options.delay)).toEqual([0, 115, 230, 345]);
  expect(deals.every(f => !f.bootHidden && !f.inputReady)).toBe(true);
  const piles = await page.evaluate(() => ['#btnDrawMain', '#btnDrawSide'].map(id => { const r = document.querySelector(`${id} .pile-stack`).getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; }));
  for (const [i, deal] of deals.entries()) {
    const p = piles[i === 3 ? 1 : 0]; expect(deal.originX).toBeCloseTo(p.x, 1); expect(deal.originY).toBeCloseTo(p.y, 1);
    expect(deal.sourceQuad).toHaveLength(4);expect(deal.frames[0].transform).toContain('matrix3d(');
  }
  const flips=await page.evaluate(()=>window.__flips);expect(flips).toHaveLength(4);expect(flips.every(f=>f.frames[0].transform==='rotateY(180deg)')).toBe(true);
  await expect(page.locator('#cardFlights')).toHaveAttribute('aria-hidden', 'true'); expect(await page.locator('#cardFlights').evaluate(n => n.inert)).toBe(true);
  await expect(page.locator('#cardFlights > *')).toHaveCount(0); expect(errors).toEqual([]);
});

test('reload during a summon resumes the exact paid state and the next RNG-dependent exchange once', async ({ page }) => {
  await recordFlights(page); const errors = await ready(page, {reduced:false}), opening = await saved(page), ember = opening.combat.hand[3];
  await page.evaluate(() => { window.__slowFlight = true; });
  await page.locator(`#hand [data-uid="${ember.uid}"]`).click(); await page.locator('[data-place="1"]').click();
  await expect(page.locator('.flight-summon')).toHaveCount(1);
  const committed = await saved(page); expect(committed.combat.playerBoard[1]?.uid).toBe(ember.uid); expect(committed.combat.hand).toHaveLength(3);
  await page.reload({waitUntil:'networkidle'}); await expect(page.locator('body')).toHaveClass(/ready/); await idle(page);
  expect(await saved(page)).toEqual(committed); expect(await page.evaluate(() => window.__flights.filter(f => f.kind === 'deal'))).toEqual([]);
  const expected = await page.evaluate(async run => {
    const [{CombatEngine}, {ENCOUNTERS}, {mulberry32}] = await Promise.all([import('/src/game/combatEngine.ts'), import('/src/game/enemies.ts'), import('/src/game/types.ts')]);
    const rng = mulberry32(run.rngState), e = CombatEngine.restore(run.combat, ENCOUNTERS[run.depthIndex], rng); e.endPlayerTurn(); return {combat:e.snapshot(), rngState:rng.state};
  }, committed);
  await page.locator('#endTurn').click(); await idle(page); const actual = await saved(page); expect(actual.combat).toEqual(expected.combat); expect(actual.rngState).toBe(expected.rngState);
  expect(actual.turnsPlayed).toBe(committed.turnsPlayed + 1); expect(errors).toEqual([]);
});

test('reload during a sacrifice never kills or charges the offered creature a second time', async ({ page }) => {
  await recordFlights(page); const errors = await ready(page, {reduced:false}), [huntress,,, ember] = (await saved(page)).combat.hand;
  await summon(page, ember.uid, 1); await page.evaluate(() => { window.__slowFlight = true; });
  await page.locator(`#hand [data-uid="${huntress.uid}"]`).click(); await page.locator('#playerLane1 .lane-unit').click(); await page.locator('[data-place="1"]').click();
  await expect(page.locator('.flight-sacrifice')).toHaveCount(1); const committed = await saved(page);
  expect(committed.combat.bones).toBe(1); expect(committed.combat.graveyard).toHaveLength(1); expect(committed.combat.playerBoard[1]?.uid).toBe(huntress.uid);
  await page.reload({waitUntil:'networkidle'}); await expect(page.locator('body')).toHaveClass(/ready/); await idle(page);
  expect(await saved(page)).toEqual(committed); await expect(page.locator('#hand .hcard')).toHaveCount(2); await expect(page.locator('#boneCount')).toHaveText('1'); await expect(page.locator('#cardFlights > *')).toHaveCount(0); expect(errors).toEqual([]);
});

test('seed zero is valid, invalid decimal input is rejected, and a same-seed replay reproduces the opening', async ({ page }) => {
  const errors = await ready(page);
  await page.locator('#btnRestart').click();
  for (const text of ['not a seed', '4294967296', '-1']) {
    await page.locator('#restartSeed').fill(text); await page.locator('#confirmRestart').click(); await expect(page.locator('#restartSeed')).toBeVisible(); expect(await page.locator('#restartSeed').evaluate(n => n.validationMessage)).not.toBe('');
  }
  await page.locator('#restartSeed').fill('0'); await page.locator('#confirmRestart').click(); await idle(page);
  const opening = await saved(page); expect(opening.seed).toBe(0); await expect(page.locator('#runSeed')).toHaveText('0');
  await page.locator('#btnRunInfo').click(); await expect(page.locator('#seedValue')).toHaveValue('0'); await page.keyboard.press('Escape');
  await summon(page, opening.combat.hand[3].uid, 0);
  await page.locator('#btnRestart').click(); await page.locator('#confirmRestart').click(); await idle(page); expect(await saved(page)).toEqual(opening);
  await page.locator('#btnRestart').click(); await page.locator('#randomizeSeed').click(); expect(await page.locator('#restartSeed').inputValue()).not.toBe('0'); expect(errors).toEqual([]);
});

test('blocked or quota-limited storage does not disable real summons or pretend that the run is saved', async ({ page }) => {
  await page.addInitScript(key => {
    const read = Storage.prototype.getItem, write = Storage.prototype.setItem;
    Storage.prototype.getItem = function(name) { if (name === key) throw new DOMException('blocked', 'SecurityError'); return read.call(this, name); };
    Storage.prototype.setItem = function(name, value) { if (name === key) throw new DOMException('quota', 'QuotaExceededError'); return write.call(this, name, value); };
  }, SAVE_KEY);
  const errors = await ready(page); await expect(page.locator('#saveState')).toHaveText('БЕЗ ЗАПИСИ');
  const ember = Number(await page.locator('#hand [data-card-id="ember"]').getAttribute('data-uid')); await summon(page, ember, 1);
  const huntress = Number(await page.locator('#hand [data-card-id="hero_huntress"]').getAttribute('data-uid')); await summon(page, huntress, 1, [ember]);
  await expect(page.locator('#boneCount')).toHaveText('1'); await page.locator('#btnRunInfo').click(); await expect(page.locator('.run-setting')).toContainText('Хранилище недоступно'); expect(errors).toEqual([]);
});

for (const legacy of [false, true]) test(legacy ? 'an old HP/energy run is archived, not silently reinterpreted as lane combat' : 'a corrupt print becomes a fresh playable run with an explicit chronicle note', async ({ page }) => {
  const raw = legacy ? JSON.stringify({version:1, rules:'cinnabar-1', playerHp:78}) : '{invalid';
  await page.addInitScript(({key, raw}) => { if (!localStorage.getItem(key)) localStorage.setItem(key, raw); }, {key:SAVE_KEY, raw});
  const errors = await ready(page); expect((await saved(page)).stage).toBe('combat'); await expect(page.locator('#hand .hcard')).toHaveCount(4); await expect(page.locator('#saveState')).toHaveText('СОХРАНЕНО');
  if (legacy) expect(await page.evaluate(() => localStorage.getItem('lacurada.descent.legacy.v1'))).toBe(raw);
  else await expect(page.locator('#log')).toContainText('Повреждённая или устаревшая запись'); expect(errors).toEqual([]);
});

test('resizing an in-flight summon clears ghosts; reduced motion then skips sacrifice flames and foil movement', async ({ page }) => {
  await recordFlights(page); const errors = await ready(page, {reduced:false}), [huntress,,, ember] = (await saved(page)).combat.hand;
  await page.evaluate(() => { window.__slowFlight = true; }); await page.locator(`#hand [data-uid="${ember.uid}"]`).click(); await page.locator('[data-place="1"]').click();
  await expect(page.locator('.flight-summon')).toHaveCount(1); await page.setViewportSize({width:980,height:490}); await idle(page); await expect(page.locator('#cardFlights > *')).toHaveCount(0);
  expect(await page.locator('#hand .hcard').evaluateAll(nodes => nodes.every(n => getComputedStyle(n).visibility === 'visible'))).toBe(true);
  await page.locator('#btnSettings').click(); await page.locator('#settingMotion').check(); await page.keyboard.press('Escape'); await page.evaluate(() => { window.__flights = []; });
  await summon(page, huntress.uid, 1, [ember.uid]); expect(await page.evaluate(() => window.__flights)).toEqual([]); await expect(page.locator('#cardFlights > *')).toHaveCount(0);
  expect(await page.locator('.foil-surface').first().evaluate(n => n.getAnimations().length)).toBe(0); expect(errors).toEqual([]);
});

test('Many Lives offers blood with a retained-card pulse, never a death/burn animation or free bone', async ({ page }) => {
  await recordFlights(page); const errors = await ready(page, {reduced:false});
  // A targeted rules fixture, produced entirely by legal engine actions. This
  // tests a sigil outside the starter deck, not a claimed full-run playthrough.
  await page.evaluate(async key => {
    const [{CombatEngine}, {ENCOUNTERS}, {mulberry32}, {deckEntry}, {RUN_FORMAT, parseRun}] = await Promise.all([
      import('/src/game/combatEngine.ts'), import('/src/game/enemies.ts'), import('/src/game/types.ts'), import('/src/game/cards.ts'), import('/src/game/runStorage.ts')]);
    const rng = mulberry32(93), deck = ['hero_fortune','rusted_blade','hero_paladin'].map(deckEntry), e = new CombatEngine({deck,enemy:ENCOUNTERS[0],openingHand:deck.map(c => c.defId)},rng); e.startCombat();
    const ember = e.hand.find(c => c.defId === 'ember'), cat = e.hand.find(c => c.defId === 'hero_fortune'); e.playCard(ember.uid,0); e.playCard(cat.uid,0,[ember.uid]);
    const run = {...RUN_FORMAT,seed:93,rngState:rng.state,stage:'combat',depthIndex:0,runDeck:deck,teeth:0,kills:0,turnsPlayed:1,rewardIds:[],marketIds:[],combat:e.snapshot()};
    if (!parseRun(run)) throw new Error('invalid Many Lives fixture'); localStorage.setItem(key,JSON.stringify(run));
  }, SAVE_KEY);
  await page.reload({waitUntil:'networkidle'}); await expect(page.locator('body')).toHaveClass(/ready/); await idle(page);
  const before = await saved(page), cat = before.combat.playerBoard[0], blade = before.combat.hand.find(c => c.defId === 'rusted_blade');
  await summon(page, blade.uid, 1, [cat.uid]); const after = await saved(page);
  expect(after.combat.playerBoard[0]).toEqual(cat); expect(after.combat.bones).toBe(before.combat.bones); expect(after.combat.graveyard).toEqual(before.combat.graveyard);
  expect(await page.evaluate(() => window.__offers)).toBe(1); expect(await page.evaluate(() => window.__flights.some(f => f.kind === 'sacrifice'))).toBe(false);
  await expect(page.locator('#playerLane0 .lane-unit')).toBeVisible(); expect(errors).toEqual([]);
});
