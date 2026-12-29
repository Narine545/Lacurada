import { expect } from '@playwright/test';

export const SAVE_KEY = 'lacurada.descent.v1';
export const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}
export async function idle(page) {
  await page.waitForFunction(() => document.querySelector('dialog[open]') ||
    document.body.classList.contains('ready') && document.querySelector('#hand')?.getAttribute('aria-busy') === 'false');
}
export async function layoutReady(page) {
  // ResizeObserver, camera matrices, WebGL and DOM projection have independent
  // scheduling. Await agreement with the CURRENT viewport, not a fixed sleep or
  // two animation frames (software WebGL may not have presented by then).
  const corners = await page.evaluate(async () => (await import('/src/scene/tableLayout.ts')).BOARD_CORNERS);
  await page.waitForFunction(({width,height,corners}) => {
    if (innerWidth!==width || innerHeight!==height) return false;
    const scene = window.__lacuradaScene, canvas = document.querySelector('#renderCanvas'), board = document.querySelector('#board');
    if (!scene || !canvas || !board) return false;
    // Chromium updates innerWidth/Height before dvh and media-query layout when
    // a software-GL frame is still in progress. Don't accept the old, internally
    // consistent layout in the new viewport while that invalidation is pending.
    const app = document.querySelector('#app').getBoundingClientRect();
    if (Math.abs(app.height-innerHeight)>1 || Math.abs(app.width-innerWidth)>1) return false;
    const engine = scene.getEngine(), r = canvas.getBoundingClientRect(), b = board.getBoundingClientRect(), m = scene.getTransformMatrix().m;
    const inline=new DOMMatrix(board.style.transform).toFloat64Array(),computed=new DOMMatrix(getComputedStyle(board).transform).toFloat64Array();
    if(!inline.every((n,i)=>Math.abs(n-computed[i])<.003))return false;
    if (Math.abs(engine.getRenderWidth()*engine.getHardwareScalingLevel()-r.width)>2 || Math.abs(engine.getRenderHeight()*engine.getHardwareScalingLevel()-r.height)>2) return false;
    const points = corners.map(([x,y,z]) => {
      const w=x*m[3]+y*m[7]+z*m[11]+m[15];
      return {x:r.left+((x*m[0]+y*m[4]+z*m[8]+m[12])/w*.5+.5)*r.width,y:r.top+(-(x*m[1]+y*m[5]+z*m[9]+m[13])/w*.5+.5)*r.height};
    });
    return Math.abs(b.left-Math.min(...points.map(p=>p.x)))<1 && Math.abs(b.right-Math.max(...points.map(p=>p.x)))<1 && Math.abs(b.top-Math.min(...points.map(p=>p.y)))<1 && Math.abs(b.bottom-Math.max(...points.map(p=>p.y)))<1;
  }, {...page.viewportSize(),corners});
}
/** CSS/container-query invalidation and the compositor can trail an inline
 * transform in software GL. Await the actual layout/pose, not just its label. */
export async function viewReady(page,view) {
  await page.waitForFunction(view=>document.querySelector('#renderCanvas')?.dataset.viewReady===view,view);
  await layoutReady(page);
}
export async function ringBell(page) {
  await page.locator('#lookBalance').click();await viewReady(page,'balance');await page.locator('#endTurn').click();await idle(page);
}
export async function inspectorReady(page) {
  await page.waitForFunction(() => {
    const object=document.querySelector('.card-object'),dialog=document.querySelector('dialog.card-detail-dialog[open]');
    if(!object || !dialog)return false;
    const width=innerWidth<=760 ? innerWidth-24 : Math.min(1180,innerWidth-44);
    if(Math.abs(dialog.getBoundingClientRect().width-width)>1)return false;
    const a=new DOMMatrix(getComputedStyle(object).transform).toFloat64Array(),b=new DOMMatrix(object.style.transform).toFloat64Array();
    return a.every((n,i)=>Math.abs(n-b[i])<.0001);
  });
}
export async function foilAligned(page) {
  await inspectorReady(page);
  await page.waitForFunction(() => {
    const canvas=document.querySelector('dialog #foilCanvas'),surface=document.querySelector('.card-obverse .foil-surface');
    if(!canvas || !surface || canvas.dataset.rendered!=='1')return false;
    const gl=canvas.getContext('webgl'),program=gl?.getParameter(gl.CURRENT_PROGRAM);if(!program)return false;
    const m=gl.getUniform(program,gl.getUniformLocation(program,'u_quad')),r=canvas.getBoundingClientRect();
    return [[0,0],[1,0],[1,1],[0,1]].every(([x,y],i)=>{
      const w=m[2]*x+m[5]*y+m[8],p=surface.children[i].getBoundingClientRect();
      return Math.abs((m[0]*x+m[3]*y+m[6])/w+r.left-p.x)<.7 && Math.abs((m[1]*x+m[4]*y+m[7])/w+r.top-p.y)<.7;
    });
  });
}
export async function ready(page, { reduced = true } = {}) {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveClass(/ready/, { timeout: 90_000 });
  await page.evaluate(() => document.fonts.ready);
  await idle(page);
  await layoutReady(page);
  await page.waitForFunction(()=>[...document.querySelectorAll("#hand .hcard")].every(n=>n.dataset.textureReady==="true"));
  return errors;
}
export async function summon(page, uid, lane, sacrifices = []) {
  await page.locator(`#hand [data-uid="${uid}"]`).click();
  for (const id of sacrifices) await page.locator(`#board [data-unit-uid="${id}"]`).click();
  await page.locator(`[data-place="${lane}"]`).click();
  await idle(page);
}
export async function restartSeed(page, seed) {
  await page.locator('#btnRestart').click();
  await page.locator('#restartSeed').fill(String(seed));
  await page.locator('#confirmRestart').click();
  await idle(page);
}
export async function readTurn(page) {
  const actions = await page.evaluate(async key => {
    const { planTurn } = await import('/tests/support/reader.ts');
    return planTurn(JSON.parse(localStorage.getItem(key)));
  }, SAVE_KEY);
  for (const action of actions) {
    if (action.type === 'play') await summon(page, action.uid, action.lane, action.sacrifices);
    else if (action.type === 'draw') { await page.locator(`[data-draw="${action.pile}"]`).click(); await idle(page); }
    else await ringBell(page);
  }
}
export async function firstReward(page) {
  for (let turn = 0; turn < 20 && (await saved(page)).stage === 'combat'; turn++) await readTurn(page);
  await expect(page.locator('#dialogTitle')).toHaveText('То, что осталось в пепле');
}
export async function projectMesh(page, name) {
  return page.evaluate(name => {
    const scene = window.__lacuradaScene, mesh = scene.getMeshByName(name);
    mesh.computeWorldMatrix(true);
    const p = mesh.getAbsolutePosition(), m = scene.getTransformMatrix().m;
    const w = p.x*m[3]+p.y*m[7]+p.z*m[11]+m[15], r = document.querySelector('canvas').getBoundingClientRect();
    return { x:r.left+((p.x*m[0]+p.y*m[4]+p.z*m[8]+m[12])/w*.5+.5)*r.width,
      y:r.top+(-(p.x*m[1]+p.y*m[5]+p.z*m[9]+m[13])/w*.5+.5)*r.height };
  }, name);
}
export async function recordFlights(page) {
  await page.addInitScript(() => {
    window.__flights = []; window.__flips = []; window.__offers = 0;
    const original = Element.prototype.animate;
    Element.prototype.animate = function(frames, options) {
      if (this.classList.contains('flight-stock')) window.__flips.push({ frames, options });
      if (this.classList.contains('card-flight')) {
        const r = this.getBoundingClientRect();
        window.__flights.push({ kind:this.dataset.motion, className:this.className, frames, options,
          originX:Number(this.dataset.originX), originY:Number(this.dataset.originY), sourceQuad:this.dataset.sourceQuad ? JSON.parse(this.dataset.sourceQuad) : null, targetQuad:this.dataset.targetQuad ? JSON.parse(this.dataset.targetQuad) : null, x:r.x, y:r.y, width:r.width, height:r.height,
          bootHidden:!!document.querySelector('.boot-screen'), inputReady:document.body.classList.contains('ready') });
      }
      if (frames.some(frame => frame.boxShadow?.includes('#a62e34'))) window.__offers++;
      const animation = original.call(this, frames, options);
      if (window.__slowFlight && this.classList.contains('card-flight')) animation.playbackRate = .02;
      return animation;
    };
  });
}
