import { test, expect } from '@playwright/test';

async function ready(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveClass(/ready/, { timeout: 90_000 });
  await page.evaluate(() => document.fonts.ready);
  // The authored deal is still allowed to finish after the page becomes ready.
  await page.waitForFunction(() => {
    const scene = window.__lacuradaScene;
    return scene.meshes.filter(mesh => mesh.metadata?.cardFace).every(mesh => {
      const hit = scene.meshes.find(target => target.metadata?.cardHit && target.metadata.uid === mesh.metadata.uid);
      return Math.abs(mesh.parent.rotation.x - Math.PI / 2) < 0.002 && mesh.parent.position.subtract(hit.position).length() < 0.003;
    });
  });
  return errors;
}

async function projectMesh(page, name, uid) {
  return page.evaluate(({ name, uid }) => {
    const scene = window.__lacuradaScene;
    const mesh = uid === undefined ? scene.getMeshByName(name) : scene.meshes.find(mesh => mesh.metadata?.cardHit && mesh.metadata.uid === uid);
    mesh.computeWorldMatrix(true);
    const p = mesh.getAbsolutePosition(), m = scene.getTransformMatrix().m;
    const w = p.x*m[3]+p.y*m[7]+p.z*m[11]+m[15];
    const r = document.querySelector('canvas').getBoundingClientRect();
    return { x: r.left + ((p.x*m[0]+p.y*m[4]+p.z*m[8]+m[12])/w*.5+.5)*r.width,
      y: r.top + (-(p.x*m[1]+p.y*m[5]+p.z*m[9]+m[13])/w*.5+.5)*r.height };
  }, { name, uid });
}

async function composition(page) {
  return page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const panel = box('.bestiary-panel'), stage = box('#scene-stage');
    const contained = selector => { const r = box(selector); return r.width > 0 && r.height > 0 && r.top >= panel.top - 1 && r.bottom <= panel.bottom + 1; };
    const scene = window.__lacuradaScene;
    const enemy = scene.getMeshByName('Bestiary plate — target');
    enemy.computeWorldMatrix(true);
    const m = scene.getTransformMatrix().m;
    const projected = enemy.getBoundingInfo().boundingBox.vectorsWorld.map(p => {
      const w = p.x*m[3]+p.y*m[7]+p.z*m[11]+m[15];
      return { x: stage.left+((p.x*m[0]+p.y*m[4]+p.z*m[8]+m[12])/w*.5+.5)*stage.width,
        y: stage.top+(-(p.x*m[1]+p.y*m[5]+p.z*m[9]+m[13])/w*.5+.5)*stage.height };
    });
    const left = Math.min(...projected.map(p => p.x)), right = Math.max(...projected.map(p => p.x));
    const top = Math.min(...projected.map(p => p.y)), bottom = Math.max(...projected.map(p => p.y));
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    const word = document.createRange(); word.selectNodeContents(document.querySelector('#enemyName').firstChild);
    const wordBox = word.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth > innerWidth || document.querySelector('.colophon').getBoundingClientRect().bottom > innerHeight + 1,
      bestiaryHeight: panel.height,
      visibleName: contained('#enemyName'), visibleLife: contained('#ehpText'), visibleIntent: contained('#intent'),
      nameFits: wordBox.left >= panel.left - 1 && wordBox.right <= panel.right + 1,
      sceneHeight: stage.height, frameHeight: box('.scene-frame').height,
      enemyHeight: bottom - top,
      enemyFits: top >= stage.top - 1 && bottom <= stage.bottom + 1 && left >= stage.left && right <= stage.right,
      enemyUncovered: hit?.id === 'renderCanvas',
      handCardHeight: box('#hand .hcard').height,
      cardArtContained: [...document.querySelectorAll('#hand .hart')].every(img => getComputedStyle(img).objectFit === 'contain'),
    };
  });
}

function assertComposition(state, width, height) {
  const label = `${width}×${height}`;
  expect(state.overflow, `${label}: no clipped footer or page overflow`).toBe(false);
  expect(state.bestiaryHeight, `${label}: real bestiary height`).toBeGreaterThan(90);
  expect(state.visibleName, `${label}: name visible inside the margin`).toBe(true);
  expect(state.nameFits, `${label}: no clipped enemy word`).toBe(true);
  expect(state.visibleLife, `${label}: enemy life visible`).toBe(true);
  expect(state.visibleIntent, `${label}: intent visible without scrolling`).toBe(true);
  expect(state.sceneHeight, `${label}: meaningful scene`).toBeGreaterThanOrEqual(100);
  expect(state.frameHeight, `${label}: meaningful plate`).toBeGreaterThanOrEqual(79);
  expect(state.enemyHeight, `${label}: creature readable`).toBeGreaterThanOrEqual(42);
  expect(state.enemyFits, `${label}: complete apparition in the scene`).toBe(true);
  expect(state.enemyUncovered, `${label}: creature not hidden behind the hand`).toBe(true);
  expect(state.handCardHeight / height, `${label}: hand height is budgeted`).toBeLessThan(0.34);
  expect(state.cardArtContained, `${label}: complete portrait art`).toBe(true);
}

test('real five-card compositions retain the creature, intent and life across wide, short and phone windows', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await ready(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, height] of [[2560, 1440], [1920, 1080], [1920, 600], [1440, 900], [1366, 768], [1280, 720], [1024, 768], [1024, 600], [980, 490], [960, 540], [820, 1180], [768, 1024], [768, 480], [640, 360], [390, 844], [360, 640], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('canvas');
      const engine = window.__lacuradaScene.getEngine();
      return Math.abs(engine.getRenderWidth() * engine.getHardwareScalingLevel() - canvas.clientWidth) < 2;
    });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assertComposition(await composition(page), width, height);
    await expect(page.locator('#endTurn')).toBeInViewport();
    await expect(page.locator('#phpText')).toBeInViewport();
    if ([980, 390, 320].includes(width)) await page.screenshot({ path: `.artifacts/composition-${width}x${height}.png` });
  }
  expect(errors).toEqual([]);
});

test.describe('the reported scaled fullscreen window', () => {
  test.use({ viewport: { width: 980, height: 490 }, deviceScaleFactor: 1.6 });
  test('keeps the bestiary and scene rather than a fullscreen hand', async ({ page }) => {
    const errors = await ready(page);
    assertComposition(await composition(page), 980, 490);
    expect(await page.evaluate(() => devicePixelRatio)).toBeCloseTo(1.6);
    await page.screenshot({ path: '.artifacts/fullscreen-repaired.png' });
    await page.keyboard.press('1');
    await page.locator('#enemyTarget').click();
    await expect(page.locator('#ehpText')).toHaveText('24 / 30');
    expect(errors).toEqual([]);
  });
});

test('physical and printed card hover keep stable hit areas, lift towards the Reader and select the same plate', async ({ page }) => {
  const errors = await ready(page);
  const uid = Number(await page.locator('#hand .hcard').first().getAttribute('data-uid'));
  const point = await projectMesh(page, undefined, uid);
  const base = await page.evaluate(uid => {
    const s = window.__lacuradaScene, face = s.meshes.find(m => m.metadata?.cardFace && m.metadata.uid === uid);
    const hit = s.meshes.find(m => m.metadata?.cardHit && m.metadata.uid === uid);
    return { y: face.parent.position.y, hitY: hit.position.y, hitPitch: hit.rotation.x };
  }, uid);
  const samples = [];
  for (let i = 0; i < 16; i++) {
    // Real pointer events around the original resting footprint, even after
    // the face has visibly left it. This used to cause up/down oscillation.
    await page.mouse.move(point.x + Math.sin(i) * 0.25, point.y + Math.cos(i) * 0.25);
    await page.waitForTimeout(65);
    samples.push(await page.evaluate(uid => {
      const s = window.__lacuradaScene, face = s.meshes.find(m => m.metadata?.cardFace && m.metadata.uid === uid);
      const hit = s.meshes.find(m => m.metadata?.cardHit && m.metadata.uid === uid);
      const stock = face.parent.getChildMeshes().find(m => m.name === 'Card edge');
      return { y: face.parent.position.y, pitch: face.parent.rotation.x, hitY: hit.position.y, hitPitch: hit.rotation.x, stockBrightness: Math.max(...stock.material.diffuseColor.asArray()) };
    }, uid));
  }
  const stable = samples.slice(-6);
  expect(Math.min(...stable.map(s => s.y))).toBeGreaterThan(base.y + 0.15);
  expect(Math.max(...stable.map(s => s.y)) - Math.min(...stable.map(s => s.y))).toBeLessThan(0.003);
  expect(Math.min(...stable.map(s => s.pitch))).toBeGreaterThan(Math.PI / 2 + 0.3);
  expect(stable.every(s => s.hitY === base.hitY && s.hitPitch === base.hitPitch)).toBe(true);
  expect(stable.every(s => s.stockBrightness < 0.2)).toBe(true);

  const card = page.locator(`#hand [data-uid="${uid}"]`), box = await card.boundingBox();
  for (let i = 0; i < 8; i++) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 2 + Math.sin(i) * .2);
    await page.waitForTimeout(65);
    expect(await card.evaluate(node => node.matches(':hover'))).toBe(true);
  }
  const after = await card.boundingBox();
  expect(after).toEqual(box); // transformed leaf, not a moving button
  await page.mouse.move(point.x, point.y);
  await page.mouse.click(point.x, point.y);
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  const enemy = await projectMesh(page, 'Bestiary plate — target');
  await page.mouse.move(enemy.x, enemy.y);
  await expect.poll(() => page.evaluate(() => window.__lacuradaScene.getMeshByName('Ritual seal — living target').metadata)).toEqual({ targeting: true, hover: true });
  const seal = await page.evaluate(() => {
    const mesh = window.__lacuradaScene.getMeshByName('Ritual seal — living target');
    return { ready: mesh.material.isReady(mesh), pickable: mesh.isPickable, oldRectangle: getComputedStyle(document.querySelector('.scene-frame'), '::after').content };
  });
  expect(seal.ready).toBe(true); expect(seal.pickable).toBe(false);
  expect(['none', 'normal']).toContain(seal.oldRectangle);
  await page.waitForTimeout(300);
  await page.screenshot({ path: '.artifacts/ritual-targeting.png' });
  await page.mouse.click(enemy.x, enemy.y);
  await expect(page.locator('#ehpText')).toHaveText('24 / 30');
  await expect.poll(() => page.evaluate(() => window.__lacuradaScene.getMeshByName('Ritual seal — living target').metadata.targeting)).toBe(false);
  expect(errors).toEqual([]);
});

test('audio stays opt-in and does not add a looping noise source when enabled', async ({ page }) => {
  await page.addInitScript(() => {
    window.__audioSources = [];
    const original = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function() {
      const source = original.call(this);
      window.__audioSources.push(source);
      return source;
    };
  });
  const errors = await ready(page);
  expect(await page.evaluate(() => window.__audioSources.length)).toBe(0);
  await page.keyboard.press('m');
  await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__audioSources.some(source => source.loop))).toBe(false);
  await page.keyboard.press('m');
  await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});
