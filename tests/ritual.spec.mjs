import { test, expect } from '@playwright/test';

async function ready(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' || message.type() === 'warning' && /needs to be imported|side.effect/i.test(message.text())) errors.push(message.text()); });
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveClass(/ready/, { timeout: 90_000 });
  await page.evaluate(() => document.fonts.ready);
  return errors;
}

async function idle(page) {
  await page.waitForFunction(() => !document.querySelector('#endTurn').disabled || document.querySelector('dialog[open]'));
}

test('the first spread is playable, locally typeset, and uses a real WebGL scene', async ({ page }) => {
  const errors = await ready(page);
  await expect(page.locator('#hand .hcard')).toHaveCount(5);
  await expect(page.locator('#phpText')).toHaveText('78 / 78');
  await expect(page.locator('#ehpText')).toHaveText('30 / 30');
  await expect(page.locator('#energyNumber')).toHaveText('3/3');
  expect(await page.locator('dialog[open]').count()).toBe(0);
  const diagnostics = await page.evaluate(() => ({
    fonts: document.fonts.check('16px "UnifrakturMaguntia"') && document.fonts.check('16px "Cormorant Garamond"'),
    meshes: window.__lacuradaScene.meshes.length,
    printReady: window.__lacuradaScene.activeCamera._postProcesses.some(post => post?.name === 'Copperplate print' && post.isReady()),
    context: window.__lacuradaScene.getEngine().webGLVersion,
    brokenImages: [...document.querySelectorAll('#hand img')].filter(image => !image.complete || !image.naturalWidth).length,
  }));
  expect(diagnostics.fonts).toBe(true);
  expect(diagnostics.meshes).toBeGreaterThan(20);
  expect(diagnostics.meshes).toBeLessThan(100); // static masonry is batched by material
  expect(diagnostics.printReady).toBe(true);
  expect(diagnostics.context).toBeGreaterThanOrEqual(1);
  expect(diagnostics.brokenImages).toBe(0);
  await page.screenshot({ path: '.artifacts/ritual-desktop.png' });
  expect(errors).toEqual([]);
});

test('attack selection, physical enemy picking, defence and the next turn stay in sync', async ({ page }) => {
  const errors = await ready(page);
  await page.keyboard.press('1');
  await expect(page.locator('#hand .hcard').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#targetPrompt')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#targetPrompt')).toBeHidden();
  await page.keyboard.press('1');
  const target = await page.evaluate(() => {
    const scene = window.__lacuradaScene;
    const enemy = scene.getMeshByName('Bestiary plate — target');
    const world = enemy.getAbsolutePosition();
    const matrix = scene.getTransformMatrix();
    const m = matrix.m;
    const x = world.x, y = world.y, z = world.z;
    const w = x*m[3]+y*m[7]+z*m[11]+m[15];
    const rect = document.querySelector('canvas').getBoundingClientRect();
    return { x: rect.left+((x*m[0]+y*m[4]+z*m[8]+m[12])/w*0.5+0.5)*rect.width,
      y: rect.top+(-(x*m[1]+y*m[5]+z*m[9]+m[13])/w*0.5+0.5)*rect.height };
  });
  await page.mouse.click(target.x, target.y);
  await expect(page.locator('#ehpText')).toHaveText('24 / 30');
  await idle(page);
  await expect(page.locator('#energyNumber')).toHaveText('2/3');
  await page.locator('#hand .hcard').filter({ hasText: 'Пепельный щит' }).click();
  await idle(page);
  await expect(page.locator('#pBlock')).toHaveAttribute('aria-label', 'Блок: 9');
  expect(await page.evaluate(() => window.__lacuradaScene.particleSystems.find(system => system.name === 'Drifting ritual embers').particleTexture.isReady())).toBe(true);
  await page.locator('#endTurn').click();
  await idle(page);
  await expect(page.locator('#turnNumber')).toHaveText('02');
  await expect(page.locator('#phpText')).toHaveText('78 / 78');
  await expect(page.locator('#energyNumber')).toHaveText('3/3');
  await expect(page.locator('#hand .hcard')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('codex pages contain real content, contain focus and block combat shortcuts', async ({ page }) => {
  const errors = await ready(page);
  await page.locator('#btnBestiary').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('tab', { name: '08' }).click();
  await expect(page.locator('#bestiaryContent')).toContainText('Король Желчи');
  await page.keyboard.press('Home');
  await expect(page.locator('#bestiaryContent')).toContainText('Сомнительный друг');
  await page.keyboard.press('e');
  await expect(page.locator('#turnNumber')).toHaveText('01');
  await page.keyboard.press('Escape');
  await expect(page.locator('#btnBestiary')).toBeFocused();
  await page.locator('#btnDeck').click();
  await expect(page.locator('.deck-row')).toHaveCount(5);
  await expect(page.locator('.deck-list')).toContainText('×4');
  await page.keyboard.press('Escape');
  await page.locator('#btnDiscardPile').click();
  await expect(page.locator('#dialogTitle')).toHaveText('То, что вернулось в прах');
  await expect(page.locator('.empty-pile')).toHaveText('Пока здесь только пепел.');
  await page.keyboard.press('Escape');
  await page.locator('#btnDrawPile').click();
  await expect(page.locator('#dialogTitle')).toHaveText('Колода добора');
  await expect(page.locator('.dialog-intro')).toContainText('5 карт');
  await page.keyboard.press('Escape');
  await page.locator('#btnHelp').click();
  await expect(page.locator('#dialogTitle')).toHaveText('Искусство остаться в живых');
  await page.getByRole('button', { name: /Я ЗАПОМНЮ/ }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(errors).toEqual([]);
});

test('print settings persist, inspection restores the HUD, and audio is opt-in', async ({ page }) => {
  const errors = await ready(page);
  await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#btnSettings').click();
  await page.locator('#settingGrain').fill('25');
  await page.locator('#settingMotion').check();
  await page.locator('#settingQuality').selectOption('balanced');
  await expect(page.locator('#grainValue')).toHaveText('25%');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveClass(/reduced-motion/);
  await page.locator('#btnInspect').click();
  await expect(page.locator('body')).toHaveClass(/inspecting/);
  await expect(page.locator('#handWrap')).toBeHidden();
  await page.locator('#btnBrand').click();
  await expect(page.locator('#handWrap')).toBeVisible();
  await expect(page.locator('#btnInspect')).toHaveText('ОСМОТРЕТЬ');
  await page.keyboard.press('m');
  await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('m');
  await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed', 'false');
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveClass(/ready/, { timeout: 90_000 });
  await page.locator('#btnSettings').click();
  await expect(page.locator('#settingGrain')).toHaveValue('25');
  await expect(page.locator('#settingMotion')).toBeChecked();
  await expect(page.locator('#settingQuality')).toHaveValue('balanced');
  expect(errors).toEqual([]);
});

test('the first guardian can be defeated and a reward leads into the next chapter', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await ready(page);
  // Disable decorative motion in this longer interaction test, not any game rules.
  await page.locator('#btnSettings').click();
  await page.locator('#settingMotion').check();
  await page.locator('#settingQuality').selectOption('balanced');
  await page.keyboard.press('Escape');
  for (let action = 0; action < 45; action++) {
    await idle(page);
    if (await page.locator('dialog[open]').count()) break;
    const playable = page.locator('#hand .hcard[aria-disabled="false"]');
    if (await playable.count()) {
      const uid = await playable.first().getAttribute('data-uid');
      const card = page.locator(`#hand [data-uid="${uid}"]`);
      await card.click();
      if (await card.count() && await card.getAttribute('aria-pressed') === 'true') await card.click();
    } else await page.locator('#endTurn').click();
  }
  await expect(page.locator('#dialogTitle')).toHaveText('То, что осталось в пепле');
  await expect(page.locator('.reward-pick')).toHaveCount(3);
  const reward = await page.evaluate(() => JSON.parse(localStorage.getItem('lacurada.descent.v1')));
  const choices = await page.locator('.reward-pick').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveClass(/ready/);
  await expect(page.locator('#dialogTitle')).toHaveText('То, что осталось в пепле');
  expect(await page.locator('.reward-pick').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).toEqual(choices);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lacurada.descent.v1')))).toEqual(reward);
  await page.keyboard.press('Escape');
  await expect(page.locator('#dialogTitle')).toHaveText('То, что осталось в пепле');
  await page.locator('#rwMaxHp').click();
  await expect(page.locator('#dialogTitle')).toHaveText('Серебряное болото');
  const interlude = await page.evaluate(() => JSON.parse(localStorage.getItem('lacurada.descent.v1')));
  expect(interlude.stage).toBe('interlude'); expect(interlude.playerMaxHp).toBe(84);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveClass(/ready/);
  await expect(page.locator('#dialogTitle')).toHaveText('Серебряное болото');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lacurada.descent.v1')))).toEqual(interlude);
  await page.locator('#btnContinue').click();
  await idle(page);
  await expect(page.locator('#enemyName')).toHaveText('Ложная ведьма');
  await expect(page.locator('#depthCount')).toHaveText('02 / 08');
  await expect(page.locator('#phpText')).toContainText('/ 84');
  expect(errors).toEqual([]);
});

test('phone and tablet layouts keep the hand, life and turn action reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await ready(page);
  await expect(page.locator('#playerHealth')).toBeVisible();
  await expect(page.locator('#phpText')).toHaveText('78 / 78');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#hand').evaluate(element => { element.scrollLeft = element.scrollWidth; });
  await expect(page.locator('#hand .hcard').last()).toBeInViewport();
  await page.locator('#hand').evaluate(element => { element.scrollLeft = 0; });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: '.artifacts/ritual-mobile.png' });
  await page.locator('#btnSettings').click();
  await expect(page.locator('#dialogTitle')).toBeInViewport();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.locator('#endTurn')).toBeInViewport();
  await expect(page.locator('#hand .hcard').last()).toBeInViewport();
  await page.screenshot({ path: '.artifacts/ritual-tablet.png' });
  expect(errors).toEqual([]);
});

test('missing WebGL presents a readable retry screen instead of a black canvas', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      if (/webgl|experimental-webgl/i.test(type)) return null;
      return getContext.call(this, type, ...args);
    };
  });
  await page.goto('/');
  await expect(page.locator('.boot-error')).toContainText('Тьма не отвечает.');
  await expect(page.locator('#retryBoot')).toBeVisible();
  await expect(page.locator('.boot-error')).toContainText('WebGL');
});

test('printed margins stay separated and every card keeps its rules inside the stock', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await ready(page);
  // Stress the columns with later-chapter lore and simultaneous status rows.
  await page.evaluate(async () => {
    document.querySelector('#marginQuote').textContent = 'Камень учёный, слепой от скал, привязанных к лицу на века, всё ещё помнит дорогу вниз. Не позволяй темноте запомнить тебя.';
    document.querySelector('#pStatus').innerHTML = '<span class="chip bad">УЯЗВ. 2</span><span class="chip bad">СЛАБ. 1</span><span class="chip rot">ГНИЕНИЕ 3</span>';
    document.querySelector('#pPowers').innerHTML = '<span class="chip buff">СТРАЖА 4</span><span class="chip buff">+1 КАРТА</span><span class="chip buff">+1 УГОЛЬ</span>';
    document.querySelector('#eStatus').innerHTML = '<span class="chip bad">УЯЗВ. 2</span><span class="chip bad">СЛАБ. 1</span><span class="chip rot">ГНИЕНИЕ 3</span>';
    const { CARDS } = await import('/src/game/cards.ts');
    const { cardHTML } = await import('/src/ui/Hud.ts');
    const hand = document.querySelector('#hand');
    hand.innerHTML = Object.values(CARDS).map((card, index) => cardHTML(card, { uid: 1000 + index, index })).join('');
    hand.classList.add('large-hand');
  });
  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 720], [1024, 768], [820, 1180], [768, 1024], [390, 844], [360, 640], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const bounds = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const title = document.createRange(); title.selectNodeContents(document.querySelector('.chapter-panel h1').firstChild);
      return {
        titleFits: title.getBoundingClientRect().left >= box('.chapter-panel').left - 1 && title.getBoundingClientRect().right <= box('.chapter-panel').right + 1,
        chapterGap: box('.player-panel').top - box('.chapter-panel').bottom,
        enemyGap: box('.turn-panel').top - box('.bestiary-panel').bottom,
        overflow: document.documentElement.scrollWidth > innerWidth,
        clippedCards: [...document.querySelectorAll('#hand .hcard')].filter(card => {
          const bottom = card.querySelector('.card-leaf').getBoundingClientRect().bottom;
          return card.querySelector('.ctext').getBoundingClientRect().bottom > bottom + 1 || card.querySelector('.card-bottom').getBoundingClientRect().bottom > bottom + 1;
        }).map(card => card.querySelector('.cname').textContent),
      };
    });
    expect(bounds.overflow, `${width}×${height}: page width`).toBe(false);
    expect(bounds.titleFits, `${width}×${height}: chapter title is not clipped`).toBe(true);
    expect(bounds.enemyGap, `${width}×${height}: enemy / turn separation`).toBeGreaterThanOrEqual(10);
    if (width > 680) expect(bounds.chapterGap, `${width}×${height}: chapter / life separation`).toBeGreaterThanOrEqual(20);
    expect(bounds.clippedCards, `${width}×${height}: complete card text`).toEqual([]);
    await expect(page.locator('#playerHealth')).toBeVisible();
    await expect(page.locator('#endTurn')).toBeInViewport();
  }
  expect(errors).toEqual([]);
});

test('defeat is a real codex ending and another descent resets the scene', async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await ready(page);
  for (let turn = 0; turn < 45; turn++) {
    await idle(page);
    if (await page.locator('dialog[open]').count()) break;
    await page.locator('#endTurn').click();
  }
  await expect(page.locator('#dialogTitle')).toHaveText('Книга захлопнулась');
  await expect(page.locator('.outcome-stats')).toContainText('Убито тварей: 0');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dialogTitle')).toHaveText('Книга захлопнулась');
  await page.screenshot({ path: '.artifacts/ritual-ending.png' });
  await page.locator('#btnAgain').click();
  await idle(page);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('#phpText')).toHaveText('78 / 78');
  await expect(page.locator('#ehpText')).toHaveText('30 / 30');
  await expect(page.locator('#energyNumber')).toHaveText('3/3');
  await expect(page.locator('#hand .hcard')).toHaveCount(5);
  await expect(page.locator('#depthCount')).toHaveText('01 / 08');
  await expect(page.locator('#turnNumber')).toHaveText('01');
  expect(await page.evaluate(() => window.__lacuradaScene.meshes.length)).toBeLessThan(100);
  expect(errors).toEqual([]);
});
