import { test, expect } from '@playwright/test';
import { saved, ready, idle, layoutReady, summon } from './support/browser.mjs';

async function composition(page) {
  return page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const stage = box('canvas'), board = box('#board'), own = box('#playerRow'), hand = box('#hand'), bell = box('#endTurn');
    const scene = window.__lacuradaScene, enemy = scene.getMeshByName('Bestiary plate — target'); enemy.computeWorldMatrix(true); const m = scene.getTransformMatrix().m;
    const pts = enemy.getBoundingInfo().boundingBox.vectorsWorld.map(p => { const w=p.x*m[3]+p.y*m[7]+p.z*m[11]+m[15]; return {x:stage.left+((p.x*m[0]+p.y*m[4]+p.z*m[8]+m[12])/w*.5+.5)*stage.width,y:stage.top+(-(p.x*m[1]+p.y*m[5]+p.z*m[9]+m[13])/w*.5+.5)*stage.height}; });
    const range = document.createRange(); range.selectNodeContents(document.querySelector('#enemyName')); const title = range.getBoundingClientRect(), heading = box('.opponent-heading');
    return {
      overflow:document.documentElement.scrollWidth > innerWidth || box('.colophon').bottom > innerHeight + 1,
      stageHeight:stage.height, boardWidth:board.width, boardHeight:board.height,
      boardFits:board.left >= stage.left - 1 && board.right <= stage.right + 1 && board.bottom <= stage.bottom + 1,
      cardsClearBell:own.bottom <= bell.top - 3,
      titleFits:title.left >= heading.left - 1 && title.right <= heading.right + 1,
      handWidth:hand.width, handCardHeight:box('#hand .hcard').height,
      handLeft:innerWidth <= 760 && innerHeight > 470 || innerWidth <= 900 && innerHeight >= innerWidth ? box('#btnDrawMain').right <= hand.left : hand.right < stage.left,
      contained:[...document.querySelectorAll('#hand .hart')].every(i => getComputedStyle(i).objectFit === 'contain'),
      enemyFits:Math.min(...pts.map(p => p.y)) >= stage.top - 2 && Math.max(...pts.map(p => p.x)) <= stage.right + 1 && Math.min(...pts.map(p => p.x)) >= stage.left - 1,
      duplicate:scene.meshes.some(mesh => mesh.metadata?.cardFace || mesh.metadata?.cardHit),
    };
  });
}
function assertComposition(state, width, height) {
  const label = `${width}×${height}`;
  expect(state.overflow, `${label}: footer and page width`).toBe(false);
  expect(state.stageHeight, `${label}: meaningful live scene`).toBeGreaterThan(180);
  expect(state.boardWidth, `${label}: four readable lanes`).toBeGreaterThan(230);
  expect(state.boardHeight, `${label}: not a collapsed board`).toBeGreaterThan(95);
  expect(state.boardFits, `${label}: projected board stays on its canvas`).toBe(true);
  expect(state.cardsClearBell, `${label}: own creatures never sit under the bell`).toBe(true);
  expect(state.titleFits, `${label}: complete opponent name`).toBe(true);
  expect(state.handLeft, `${label}: piles and hand remain anchored at left`).toBe(true);
  expect(state.handCardHeight, `${label}: actual readable hand stock`).toBeGreaterThan(110);
  expect(state.handCardHeight / height, `${label}: hand does not swallow the scene`).toBeLessThan(.4);
  expect(state.contained, `${label}: no illustration crop`).toBe(true);
  expect(state.enemyFits, `${label}: complete head and silhouette width`).toBe(true);
  expect(state.duplicate, `${label}: one persistent hand`).toBe(false);
}

test('the actual four-card spread fits wide, short, tablet and phone windows without losing the table', async ({ page }) => {
  test.setTimeout(240_000); const errors = await ready(page);
  for (const [width,height] of [[2560,1440],[1920,1080],[1920,600],[1440,900],[1366,768],[1280,720],[1024,768],[1024,600],[980,490],[960,540],[820,1180],[768,1024],[768,480],[640,360],[390,844],[360,640],[320,568]]) {
    await page.setViewportSize({width,height});
    await layoutReady(page);
    assertComposition(await composition(page),width,height); await expect(page.locator('#endTurn')).toBeInViewport();
    if ([980,768,390,320].includes(width)) await page.screenshot({path:`.artifacts/lanes-responsive-${width}x${height}.png`});
  }
  expect(errors).toEqual([]);
});

test.describe('the reported scaled fullscreen window', () => {
  test.use({viewport:{width:980,height:490},deviceScaleFactor:1.6});
  test('keeps the table and enables a real keyboard summon, rather than a fullscreen hand', async ({ page }) => {
    const errors = await ready(page); assertComposition(await composition(page),980,490); expect(await page.evaluate(() => devicePixelRatio)).toBeCloseTo(1.6);
    await page.keyboard.press('4'); await page.keyboard.press('a'); await idle(page);
    await expect(page.locator('#playerLane0 .lane-unit')).toContainText('Уголёк'); expect((await saved(page)).combat.hand).toHaveLength(3); expect(errors).toEqual([]);
  });
});

for (const [width,height] of [[320,568],[640,360]]) test(`blood, bone summons and the bell remain clickable at ${width}×${height}`, async ({ page }) => {
  await page.setViewportSize({width,height}); const errors=await ready(page), opening=await saved(page), [huntress,digger,paladin,ember]=opening.combat.hand;
  await summon(page,ember.uid,1); await summon(page,huntress.uid,1,[ember.uid]);
  await page.locator('#endTurn').click(); await idle(page); await page.locator('#btnDrawSide').click(); await idle(page);
  const next=(await saved(page)).combat.hand.find(c=>c.defId==='ember'); await summon(page,next.uid,0);
  await summon(page,paladin.uid,1,[huntress.uid,next.uid]); await summon(page,digger.uid,0);
  await expect(page.locator('#playerRow .lane-unit')).toHaveCount(2); await expect(page.locator('#boneCount')).toHaveText('1');
  await page.screenshot({path:`.artifacts/lanes-playing-${width}x${height}.png`});
  await page.locator('#playerLane0 .lane-unit').click(); await expect(page.locator('#dialogTitle')).toHaveText('Могильщица'); await page.keyboard.press('Escape');
  await page.locator('#endTurn').click(); await idle(page); expect((await saved(page)).combat.turn).toBe(3); expect(errors).toEqual([]);
});

test('stable card buttons retain hover and keyboard focus while only the printed leaf lifts', async ({ page }) => {
  const errors = await ready(page,{reduced:false}), card = page.locator('#hand .hcard').first(), before = await card.boundingBox();
  for (let i=0;i<8;i++) { await page.mouse.move(before.x+before.width/2,before.y+before.height-2); await page.waitForTimeout(50); expect(await card.evaluate(n => n.matches(':hover'))).toBe(true); }
  expect(await card.boundingBox()).toEqual(before);
  expect(await card.locator('.card-leaf').evaluate(n => new DOMMatrix(getComputedStyle(n).transform).m42)).toBeLessThan(-4);
  await card.click(); await expect(card).toHaveAttribute('aria-pressed','true'); await page.keyboard.press('Escape'); await expect(card).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#tooltip')).toBeHidden(); // Escape dismisses it, even while the same button keeps focus.
  await page.locator('#endTurn').focus(); await card.focus(); await expect(card).toBeFocused(); await expect(page.locator('#tooltip')).toBeVisible(); expect(errors).toEqual([]);
});

test('every one of the 201 printed names, sigils and stat lines stays inside the stock at supported sizes', async ({ page }) => {
  test.setTimeout(180_000); const errors = await ready(page);
  // Typography-only stress fixture. Reuse the tiny local back to avoid decoding
  // all 200 full-resolution originals at once; production artwork is unchanged.
  await page.evaluate(async () => {
    const [{CARDS},{cardHTML},{CARD_BACK_URL}] = await Promise.all([import('/src/game/cards.ts'),import('/src/ui/CardMarkup.ts'),import('/src/scene/textures.ts')]);
    const hand=document.querySelector('#hand'); hand.innerHTML=Object.values(CARDS).map((card,index) => cardHTML(card,{uid:1000+index,index})).join('');
    hand.querySelectorAll('img').forEach(img => { img.src=CARD_BACK_URL; img.removeAttribute('style'); });
  });
  for (const [width,height] of [[1920,1080],[1440,900],[1280,720],[1024,768],[980,490],[820,1180],[768,1024],[640,360],[390,844],[320,568]]) {
    await page.setViewportSize({width,height}); await layoutReady(page);
    const clipped = await page.locator('#hand .hcard').evaluateAll(cards => cards.filter(card => {
      // These elements all rotate with the same stock. Compare their local
      // layout boxes, not overlapping axis-aligned bounds of rotated rectangles.
      const leaf=card.querySelector('.card-leaf');
      const box=selector => { const s=getComputedStyle(card.querySelector(selector)), top=parseFloat(s.top); return {top,bottom:top+parseFloat(s.height)}; };
      const copy=box('.card-copy'), stats=box('.card-bottom'), heading=box('.card-heading');
      const title=card.querySelector('.cname'), titleWidth=parseFloat(getComputedStyle(title).width), copyWidth=parseFloat(getComputedStyle(card.querySelector('.card-copy')).width);
      return copy.top < heading.bottom-.1 || copy.bottom > stats.top+.1 || stats.bottom > leaf.clientHeight+.5 || titleWidth > copyWidth+.1 || title.scrollWidth > title.clientWidth+1;
    }).map(c => c.dataset.cardId));
    expect(clipped,`${width}×${height}: uncut card typography`).toEqual([]); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('the searchable archive contains all imported art and the original vow, with genuinely different static foil materials', async ({ page }) => {
  const errors = await ready(page), initial=await saved(page);
  await page.locator('#btnArchive').click(); await expect(page.locator('#cardArchive .hcard')).toHaveCount(24); await expect(page.locator('#archiveCount')).toContainText('201 / 201');
  await page.locator('#archiveFamily').selectOption('hero'); await expect(page.locator('#archiveCount')).toContainText('147 / 201');
  const materials=await page.locator('#cardArchive .hcard').evaluateAll(nodes => nodes.map(n => ({classes:n.className,background:getComputedStyle(n.querySelector('.foil-surface')).backgroundImage,mask:getComputedStyle(n.querySelector('.hart')).maskImage})));
  expect(new Set(materials.map(m => m.background)).size).toBeGreaterThan(5); expect(materials.every(m => m.mask !== 'none')).toBe(true);
  await page.locator('#archiveSearch').fill('hero_lifter'); await expect(page.locator('#cardArchive .hcard')).toHaveCount(1); await page.screenshot({path:'.artifacts/lanes-foil.png'});
  await page.locator('#archiveSearch').fill(''); await page.locator('#archiveFamily').selectOption('all'); await page.locator('#archiveSearch').fill('cinnabar_vow');
  const vow=page.locator('#cardArchive .hcard'); await expect(vow).toContainText('Киноварный обет'); await expect(vow).toContainText('Тройной разрез'); await expect(vow.locator('img')).toHaveJSProperty('naturalWidth',768);
  await page.locator('[data-archive-card="cinnabar_vow"]').click(); await expect(page.locator('#dialogTitle')).toHaveText('Киноварный обет'); await expect(page.locator('.detail-cost')).toContainText('1 крови');
  await page.keyboard.press('Escape'); expect(await saved(page)).toEqual(initial); expect(errors).toEqual([]);
});

test('audio starts only on request and enabling it never adds a continuous noise loop', async ({ page }) => {
  await page.addInitScript(() => {
    window.__audioSources=[]; const original=AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource=function() { const source=original.call(this); window.__audioSources.push(source); return source; };
  });
  const errors=await ready(page); expect(await page.evaluate(() => window.__audioSources.length)).toBe(0);
  await page.keyboard.press('m'); await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed','true'); await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__audioSources.some(s => s.loop))).toBe(false); await page.keyboard.press('m'); await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed','false'); expect(errors).toEqual([]);
});
