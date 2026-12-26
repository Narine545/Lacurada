import { test, expect } from '@playwright/test';

const KEY = 'lacurada.descent.v1';
async function idle(page) {
  await page.waitForFunction(() => !document.querySelector('#endTurn').disabled || document.querySelector('dialog[open]'));
}
async function ready(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveClass(/ready/, { timeout: 90_000 });
  await idle(page);
  return errors;
}
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);

async function recordFlights(page) {
  await page.addInitScript(() => {
    window.__flights = [];
    const nativeAnimate = Element.prototype.animate;
    Element.prototype.animate = function(frames, options) {
      if (this.closest('#cardFlights')) {
        const rect = this.getBoundingClientRect();
        window.__flights.push({ kind: this.dataset.motion, className: this.className, frames, options,
          originX: Number(this.dataset.originX), originY: Number(this.dataset.originY),
          x: rect.x, y: rect.y, width: rect.width, height: rect.height,
          bootHidden: !!document.querySelector('.boot-screen'),
          inputReady: document.body.classList.contains('ready'),
        });
      }
      const animation = nativeAnimate.call(this, frames, options);
      if (window.__slowBurn && this.dataset.motion === 'burn') animation.playbackRate = .05;
      return animation;
    };
  });
}

test('the initial five leaves visibly deal from the real deck, spells burn and turn discard cleans up', async ({ page }) => {
  await recordFlights(page);
  const errors = await ready(page);
  const deals = await page.evaluate(() => window.__flights.filter(flight => flight.kind === 'deal'));
  expect(deals).toHaveLength(5);
  expect(deals.every(deal => !deal.bootHidden)).toBe(true); // not animating under the loading screen
  expect(deals.every(deal => !deal.inputReady)).toBe(true); // ready means the keyboard is actually live
  expect(deals.map(deal => deal.options.delay)).toEqual([0, 64, 128, 192, 256]);
  const deck = await page.evaluate(() => {
    const s = window.__lacuradaScene, pile = s.getTransformNodeByName('Draw pile'), p = pile.position.clone();
    p.y += .1;
    const m = s.getTransformMatrix().m, w = p.x*m[3]+p.y*m[7]+p.z*m[11]+m[15];
    const r = document.querySelector('canvas').getBoundingClientRect();
    return { x: r.left+((p.x*m[0]+p.y*m[4]+p.z*m[8]+m[12])/w*.5+.5)*r.width,
      y: r.top+(-(p.x*m[1]+p.y*m[5]+p.z*m[9]+m[13])/w*.5+.5)*r.height };
  });
  for (const deal of deals) {
    expect(Math.abs(deal.originX - deck.x)).toBeLessThan(2);
    expect(Math.abs(deal.originY - deck.y)).toBeLessThan(2);
    expect(deal.frames[0].transform).toContain('rotateY(180deg)');
    const start = await page.evaluate(frame => { const m = new DOMMatrix(frame); return { x: m.m41, y: m.m42 }; }, deal.frames[0].transform);
    expect(deal.x + deal.width / 2 + start.x).toBeCloseTo(deal.originX, 1);
    expect(deal.y + deal.height / 2 + start.y).toBeCloseTo(deal.originY, 1);
  }
  await expect(page.locator('#cardFlights')).toHaveAttribute('aria-hidden', 'true');
  expect(await page.locator('#cardFlights').evaluate(node => node.inert)).toBe(true);
  await expect(page.locator('#cardFlights > *')).toHaveCount(0);
  const before = await saved(page);
  await page.locator('#hand .hcard').filter({ hasText: 'Свеча в склепе' }).click();
  await idle(page);
  const after = await saved(page);
  expect(after.combat.exhaustPile).toHaveLength(1);
  expect(after.combat.hand).toHaveLength(5); // exhaust one, actually draw one
  expect(after.combat.drawPile).toHaveLength(before.combat.drawPile.length - 1);
  const effects = await page.evaluate(() => window.__flights);
  expect(effects.some(effect => effect.kind === 'burn')).toBe(true);
  expect(effects.some(effect => effect.frames.some(frame => frame.clipPath?.includes('100% 0')))).toBe(true);
  expect(effects.filter(effect => effect.className.includes('card-cinder'))).toHaveLength(14);
  await expect(page.locator('#cardFlights > *')).toHaveCount(0);
  await expect(page.locator('#hand .hcard')).toHaveCount(5);
  expect(await page.locator('#hand .hcard').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).visibility === 'visible'))).toBe(true);
  await page.locator('#endTurn').click(); await idle(page);
  expect((await page.evaluate(() => window.__flights)).filter(flight => flight.kind === 'discard')).toHaveLength(5);
  await expect(page.locator('#turnNumber')).toHaveText('02');
  await expect(page.locator('#cardFlights > *')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a mid-animation reload restores exact piles and RNG, without re-dealing or paying a spell twice', async ({ page }) => {
  await recordFlights(page);
  const errors = await ready(page);
  await page.evaluate(() => { window.__slowBurn = true; });
  await page.locator('#hand .hcard').filter({ hasText: 'Свеча в склепе' }).click();
  await expect(page.locator('.flight-burn')).toHaveCount(1);
  // Rules are committed synchronously; do not wait for its theatrical burning.
  const committed = await saved(page);
  expect(committed.combat.exhaustPile).toHaveLength(1);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveClass(/ready/);
  await idle(page);
  expect(await saved(page)).toEqual(committed);
  expect(await page.evaluate(() => window.__flights.filter(flight => flight.kind === 'deal'))).toEqual([]);
  await expect(page.locator('#exhaustCount')).toHaveText('01');
  await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#runSeed')).toHaveText(String(committed.seed));
  const continuation = await page.evaluate(async snapshot => {
    const [{ CombatEngine }, { ENCOUNTERS }, { mulberry32 }] = await Promise.all([
      import('/src/game/combatEngine.ts'), import('/src/game/enemies.ts'), import('/src/game/types.ts'),
    ]);
    const rng = mulberry32(snapshot.rngState);
    const engine = CombatEngine.restore(snapshot.combat, ENCOUNTERS[snapshot.depthIndex], rng);
    engine.endPlayerTurn();
    return { combat: engine.snapshot(), rngState: rng.state };
  }, committed);
  await page.locator('#endTurn').click(); await idle(page);
  const actual = await saved(page);
  expect(actual.combat).toEqual(continuation.combat);
  expect(actual.rngState).toBe(continuation.rngState);
  expect(actual.turnsPlayed).toBe(committed.turnsPlayed + 1);
  expect(errors).toEqual([]);
});

test('an explicit seed can replay the entire opening, rejects invalid input and stays visible in the imprint', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await ready(page);
  await page.locator('#btnRestart').click();
  await page.locator('#restartSeed').fill('not a seed');
  await page.locator('#confirmRestart').click();
  await expect(page.locator('#restartSeed')).toBeVisible();
  expect(await page.locator('#restartSeed').evaluate(input => input.validationMessage)).not.toBe('');
  await page.locator('#restartSeed').fill('4294967296'); await page.locator('#confirmRestart').click();
  await expect(page.locator('#restartSeed')).toBeVisible();
  await page.locator('#restartSeed').fill('0'); await page.locator('#confirmRestart').click(); await idle(page);
  const opening = await saved(page);
  expect(opening.seed).toBe(0);
  await expect(page.locator('#runSeed')).toHaveText('0');
  await page.locator('#btnRunInfo').click();
  await expect(page.locator('#seedValue')).toHaveValue('0');
  await expect(page.locator('.run-setting')).toContainText('Сохранено в этом браузере');
  await page.keyboard.press('Escape');
  await page.keyboard.press('1'); await page.locator('#enemyTarget').click(); await idle(page);
  expect((await saved(page)).combat.enemy.hp).toBe(24);
  await page.locator('#btnRestart').click(); await page.locator('#confirmRestart').click(); await idle(page);
  expect(await saved(page)).toEqual(opening);
  await page.locator('#btnRestart').click(); await page.locator('#randomizeSeed').click();
  expect(await page.locator('#restartSeed').inputValue()).not.toBe('0');
  await page.locator('#restartSeed').fill('4242'); await page.locator('#confirmRestart').click(); await idle(page);
  expect((await saved(page)).seed).toBe(4242);
  expect((await saved(page)).rngState).not.toBe(opening.rngState);
  expect(errors).toEqual([]);
});

test('blocked storage does not break combat or falsely claim the run is saved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(key => {
    const read = Storage.prototype.getItem, write = Storage.prototype.setItem;
    Storage.prototype.getItem = function(name) { if (name === key) throw new DOMException('blocked', 'SecurityError'); return read.call(this, name); };
    Storage.prototype.setItem = function(name, value) { if (name === key) throw new DOMException('quota', 'QuotaExceededError'); return write.call(this, name, value); };
  }, KEY);
  const errors = await ready(page);
  await expect(page.locator('#saveState')).toHaveText('БЕЗ ЗАПИСИ');
  await page.locator('#hand .hcard').filter({ hasText: 'Пепельный щит' }).click(); await idle(page);
  await expect(page.locator('#pBlock')).toHaveAttribute('aria-label', 'Блок: 9');
  await expect(page.locator('#energyNumber')).toHaveText('2/3');
  await page.locator('#btnRunInfo').click();
  await expect(page.locator('.run-setting')).toContainText('Хранилище недоступно');
  expect(errors).toEqual([]);
});

test('a corrupt print is replaced with a fresh, playable run', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '{invalid'), KEY);
  const errors = await ready(page);
  await expect(page.locator('#saveState')).toHaveText('СОХРАНЕНО');
  expect((await saved(page)).stage).toBe('combat');
  await expect(page.locator('#hand .hcard')).toHaveCount(5);
  await expect(page.locator('#log')).toContainText('Повреждённая или устаревшая запись');
  expect(errors).toEqual([]);
});

test('the new original plate is in the card archive, not secretly added to the starter deck', async ({ page }) => {
  const errors = await ready(page);
  const initial = await saved(page);
  await page.locator('#btnDeck').click(); await page.locator('#btnCardArchive').click();
  await expect(page.locator('#dialogTitle')).toHaveText('Листы, найденные под камнем');
  await expect(page.locator('.card-archive .hcard')).toHaveCount(25);
  const card = page.locator('.card-archive .hcard').first();
  await expect(card).toContainText('Киноварный обет');
  await expect(card).toContainText('Сила +2 до конца боя');
  await expect(card.locator('img')).toHaveJSProperty('naturalWidth', 768);
  await page.screenshot({ path: '.artifacts/cinnabar-card-archive.png' });
  await page.keyboard.press('Escape');
  await expect(page.locator('#btnDeck')).toBeFocused();
  expect(await saved(page)).toEqual(initial);
  await expect(page.locator('#deckCount')).toHaveText('10');
  expect(errors).toEqual([]);
});

test('reduced motion skips flying and burning; resizing a normal cast cannot leave hidden or orphaned leaves', async ({ page }) => {
  await recordFlights(page);
  const errors = await ready(page);
  // Hold just the first cast long enough to resize deterministically, without
  // changing game time, the enemy, combat rules or the animation implementation.
  await page.evaluate(() => {
    const native = Element.prototype.animate;
    Element.prototype.animate = function(frames, options) {
      const animation = native.call(this, frames, options);
      if (this.dataset.motion === 'burn') animation.playbackRate = .05;
      return animation;
    };
  });
  await page.locator('#hand .hcard').filter({ hasText: 'Молитва у колодца' }).click();
  await expect(page.locator('.flight-burn')).toHaveCount(1);
  await page.setViewportSize({ width: 980, height: 490 });
  await idle(page);
  await expect(page.locator('#cardFlights > *')).toHaveCount(0);
  await expect(page.locator('#hand .hcard')).toHaveCount(6);
  expect(await page.locator('#hand .hcard').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).visibility === 'visible'))).toBe(true);
  await page.locator('#btnSettings').click(); await page.locator('#settingMotion').check(); await page.keyboard.press('Escape');
  await page.evaluate(() => { window.__flights = []; });
  await page.locator('#hand .hcard').filter({ hasText: 'Свеча в склепе' }).click(); await idle(page);
  expect(await page.evaluate(() => window.__flights)).toEqual([]);
  await expect(page.locator('#cardFlights > *')).toHaveCount(0);
  expect(errors).toEqual([]);
});
