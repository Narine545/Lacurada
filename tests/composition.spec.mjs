import { test, expect } from '@playwright/test';
import { saved, ready, idle, layoutReady, viewReady, ringBell, summon } from './support/browser.mjs';

async function composition(page) {
  return page.evaluate(() => {
    const box=s=>document.querySelector(s).getBoundingClientRect(),stage=box('#renderCanvas'),board=box('#board'),scene=window.__lacuradaScene;
    const hand=[...document.querySelectorAll('#hand .hcard')],face=hand[0].querySelector('.card-registration').getBoundingClientRect(),root=scene.getTransformNodeByName('handRoot — held in front of the Reader');
    const range=document.createRange();range.selectNodeContents(document.querySelector('#enemyName'));const title=range.getBoundingClientRect(),heading=box('.opponent-heading');
    return {
      overflow:document.documentElement.scrollWidth>innerWidth || box('.colophon').bottom>innerHeight+1 || scrollY!==0,
      fullscreen:stage.x===0 && stage.y===0 && Math.abs(stage.width-innerWidth)<1 && Math.abs(stage.height-innerHeight)<1,
      boardWidth:board.width,boardHeight:board.height,boardFits:board.left>=-1 && board.right<=innerWidth+1,
      titleFits:title.left>=heading.left-1 && title.right<=heading.right+1,
      handFront:hand.every(n=>{const r=n.getBoundingClientRect();return r.top>innerHeight*.65 && r.top<innerHeight*.96 && Math.min(innerWidth,r.right)-Math.max(0,r.left)>18 && Math.min(innerHeight,r.bottom)-Math.max(0,r.top)>35;}),
      faceHeight:face.height,
      hand3D:root.parent===scene.activeCamera && scene.meshes.filter(m=>m.metadata?.handFace).length===hand.length && scene.meshes.filter(m=>m.metadata?.handHit).length===hand.length,
      textures:hand.every(n=>n.dataset.textureReady==='true'),
      rightPiles:box('#btnDrawMain').left>innerWidth/2 && scene.getTransformNodeByName('Main deck stack').position.x<0 && scene.getTransformNodeByName('Ember side deck stack').position.x<0,
      contained:hand.every(n=>{const s=getComputedStyle(n.querySelector('.hart'));return s.objectFit==='contain' && s.maskImage==='none';}),
      unframed:hand.every(n=>getComputedStyle(n.querySelector('.card-leaf')).outlineStyle==='none'),
      eye:scene.activeCamera.position.asArray(),table:scene.getMeshByName('Walnut top — rounded corners, worn bevel and ogee edge').position.asArray(),
    };
  });
}
function assertComposition(s,w,h) {
  const label=`${w}×${h}`;
  expect(s.overflow,`${label}: fixed page, no focus-induced scrolling`).toBe(false);expect(s.fullscreen,`${label}: uninterrupted full-screen scene`).toBe(true);
  expect(s.boardWidth,`${label}: four lanes`).toBeGreaterThan(180);expect(s.boardHeight,`${label}: seated perspective`).toBeGreaterThan(90);expect(s.boardFits,`${label}: usable horizontal field`).toBe(true);
  expect(s.titleFits,`${label}: complete opponent name`).toBe(true);expect(s.handFront,`${label}: reachable foreground fan`).toBe(true);expect(s.faceHeight,`${label}: physical card size`).toBeGreaterThan(120);
  expect(s.hand3D,`${label}: one real camera-parented hand with static hitboxes`).toBe(true);expect(s.textures).toBe(true);expect(s.rightPiles,`${label}: adjacent right-hand decks`).toBe(true);expect(s.contained).toBe(true);expect(s.unframed).toBe(true);
  expect(s.eye).toEqual([0,3.25,w/h<.9?3.1:4.9]);expect(s.table).toEqual([0,0,0]);
}

test('the stationary table fills all seventeen windows and the one 3D fan stays in the foreground',async({page})=>{
  test.setTimeout(240_000);const errors=await ready(page);
  for(const[width,height]of[[2560,1440],[1920,1080],[1920,600],[1440,900],[1366,768],[1280,720],[1024,768],[1024,600],[980,490],[960,540],[820,1180],[768,1024],[768,480],[640,360],[390,844],[360,640],[320,568]]){
    await page.setViewportSize({width,height});await layoutReady(page);assertComposition(await composition(page),width,height);
    if([980,390,320].includes(width))await page.screenshot({timeout:90_000,path:`.artifacts/seated-responsive-${width}x${height}.png`});
  }
  expect(errors).toEqual([]);
});

test.describe('the reported scaled fullscreen window',()=>{
  test.use({viewport:{width:980,height:490},deviceScaleFactor:1.6});
  test('keeps a seated view and enables a real keyboard summon',async({page})=>{
    const errors=await ready(page);assertComposition(await composition(page),980,490);expect(await page.evaluate(()=>devicePixelRatio)).toBeCloseTo(1.6);
    await page.keyboard.press('4');await page.keyboard.press('a');await idle(page);await expect(page.locator('#playerLane0 .lane-unit')).toContainText('Уголёк');expect((await saved(page)).combat.hand).toHaveLength(3);expect(errors).toEqual([]);
  });
});

for(const[width,height]of[[320,568],[640,360]])test(`blood, bone summons, right decks and the left bell remain clickable at ${width}×${height}`,async({page})=>{
  await page.setViewportSize({width,height});const errors=await ready(page),opening=await saved(page),[huntress,digger,paladin,ember]=opening.combat.hand;
  await summon(page,ember.uid,1);await summon(page,huntress.uid,1,[ember.uid]);await ringBell(page);await viewReady(page,'decks');
  await page.locator('#btnDrawSide').click();await idle(page);await viewReady(page,'seated');
  const next=(await saved(page)).combat.hand.find(c=>c.defId==='ember');await summon(page,next.uid,0);await summon(page,paladin.uid,1,[huntress.uid,next.uid]);await summon(page,digger.uid,0);
  await expect(page.locator('#playerRow .lane-unit')).toHaveCount(2);await expect(page.locator('#boneCount')).toHaveText('1');await page.screenshot({timeout:90_000,path:`.artifacts/seated-playing-${width}x${height}.png`});
  await page.locator('#playerLane0 .lane-unit').click();await expect(page.locator('#dialogTitle')).toHaveText('Могильщица');await page.keyboard.press('Escape');await ringBell(page);expect((await saved(page)).combat.turn).toBe(3);expect(await page.evaluate(()=>scrollY)).toBe(0);expect(errors).toEqual([]);
});

test('hover lifts the real mesh above a complete, continuous native hit region without drifting its resting collider',async({page})=>{
  const errors=await ready(page,{reduced:false}),card=page.locator('#hand .hcard').nth(1),uid=Number(await card.getAttribute('data-uid')),before=await card.boundingBox();
  const collider=()=>page.evaluate(uid=>{const h=window.__lacuradaScene.getMeshByName(`hitboxMesh:${uid}`);return{position:h.position.asArray(),scale:h.scaling.asArray()};},uid),rest=await collider();
  // Use the actually exposed part of the stock, not a point below the viewport.
  const x=before.x+before.width*.45,y=Math.min(850,before.y+before.height*.3);
  await page.mouse.move(x,y);
  await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y>1.78,uid);
  for(let i=0;i<5;i++){await page.mouse.move(x,y+i);expect(await card.evaluate(n=>n.matches(':hover'))).toBe(true);}
  expect(await collider()).toEqual(rest);expect((await card.boundingBox()).y).toBeLessThan(before.y-80);
  const pose=await page.evaluate(uid=>{const s=window.__lacuradaScene,m=s.getMeshByName(`visualNode:${uid}`),h=s.getMeshByName(`hitboxMesh:${uid}`);return{lift:m.position.y,forward:m.position.z,hitY:h.position.y,faceCount:s.meshes.filter(m=>m.metadata?.handFace===uid).length};},uid);
  expect(pose.lift).toBeGreaterThan(1.78);expect(pose.forward).toBeLessThan(-.3);expect(pose.hitY).toBe(0);expect(pose.faceCount).toBe(1);
  expect(await card.locator('.card-heading').evaluate(n=>getComputedStyle(n).opacity)).toBe('0');
  await card.click();await expect(card).toHaveAttribute('aria-pressed','true');await page.keyboard.press('Escape');await expect(card).toHaveAttribute('aria-pressed','false');await viewReady(page,'seated');
  await expect(page.locator('#tooltip')).toBeHidden();await page.locator('#endTurn').focus();await card.focus();await expect(card).toBeFocused();await expect(page.locator('#tooltip')).toBeVisible();await expect(page.locator('#tooltip .guide-label')).toContainText('БЕЗ ЖЕРТВ');expect(await page.evaluate(()=>scrollY)).toBe(0);expect(errors).toEqual([]);
});

test('all 201 live 3D titles and archive names, sigils and stats fit their own stock',async({page})=>{
  test.setTimeout(180_000);const errors=await ready(page);
  const titles=await page.evaluate(async()=>{
    const[{CARDS},{heldTitle,cardPrintFonts}]=await Promise.all([import('/src/game/cards.ts'),import('/src/scene/HeldCardTexture.ts')]),ctx=document.createElement('canvas').getContext('2d');await cardPrintFonts();
    return Object.values(CARDS).filter(card=>{const t=heldTitle(ctx,card.name);return t.lines.length>2 || t.lines.some(line=>ctx.measureText(line).width>438);}).map(c=>c.id);
  });expect(titles).toEqual([]);
  await page.evaluate(async()=>{
    const[{CARDS},{cardHTML},{CARD_BACK_URL}]=await Promise.all([import('/src/game/cards.ts'),import('/src/ui/CardMarkup.ts'),import('/src/scene/textures.ts')]);
    const fixture=document.createElement('div');fixture.id='typographyFixture';fixture.style.cssText='position:fixed;left:-9999px;top:0;width:160px;visibility:hidden';fixture.innerHTML=Object.values(CARDS).map(c=>cardHTML(c)).join('');fixture.querySelectorAll('img').forEach(i=>{i.src=CARD_BACK_URL;});document.body.appendChild(fixture);
  });
  for(const width of[240,180,144,120,100,85]){
    await page.locator('#typographyFixture').evaluate((n,width)=>{n.style.width=`${width}px`;},width);
    await page.waitForFunction(width=>[...document.querySelectorAll('#typographyFixture .hcard')].every(card=>Math.abs(card.clientWidth-width)<1 && Math.abs(parseFloat(getComputedStyle(card.querySelector('.cname')).fontSize)-(width<=110?10:Math.max(10,Math.min(39,width*.121))))<.1),width);
    const clipped=await page.locator('#typographyFixture .hcard').evaluateAll(cards=>cards.filter(card=>{
      const leaf=card.querySelector('.card-leaf'),box=s=>{const c=getComputedStyle(card.querySelector(s)),top=parseFloat(c.top);return{top,bottom:top+parseFloat(c.height)};},copy=box('.card-copy'),stats=box('.card-bottom'),heading=box('.card-heading'),title=card.querySelector('.cname');
      return copy.top<heading.bottom-.1 || copy.bottom>stats.top+.1 || stats.bottom>leaf.clientHeight+.5 || title.scrollWidth>title.clientWidth+1;
    }).map(c=>c.dataset.cardId));expect(clipped,`${width}px: archive typography`).toEqual([]);
  }expect(errors).toEqual([]);
});

test('the searchable archive retains the original vow, complete art and explicit matte / foil eligibility',async({page})=>{
  const errors=await ready(page),initial=await saved(page);
  await page.locator('#btnArchive').click();await expect(page.locator('#cardArchive .hcard')).toHaveCount(24);await expect(page.locator('#archiveCount')).toContainText('201 / 201');await page.locator('#archiveFamily').selectOption('hero');await expect(page.locator('#archiveCount')).toContainText('147 / 201');await page.locator('#archiveFamily').selectOption('all');
  for(const id of['worm_crown','hero_wormview','hero_renaiss','hero_double','hero_lookout','pilgrim_mace','hero_piper','hero_duelist','hero_sultana','spit_resin']){
    await page.locator('#archiveSearch').fill(id);const card=page.locator(`#cardArchive [data-card-id="${id}"]`);await expect(card).toHaveCount(1);await expect(card.locator('img')).toHaveJSProperty('complete',true);await expect(card.locator('img')).not.toHaveJSProperty('naturalWidth',0);
    const state=await card.evaluate(n=>{const i=n.querySelector('img'),s=getComputedStyle(i),r=n.getBoundingClientRect();return{ratio:r.width/r.height,fit:s.objectFit,mask:s.maskImage,foil:!!n.querySelector('.foil-surface')};});expect(state.ratio).toBeCloseTo(2/3,3);expect(state.fit).toBe('contain');expect(state.mask).toBe('none');expect(state.foil).toBe(!['worm_crown','pilgrim_mace','hero_piper','spit_resin'].includes(id));
  }
  await page.locator('#archiveSearch').fill('cinnabar_vow');const vow=page.locator('#cardArchive .hcard');await expect(vow).toContainText('Киноварный обет');await expect(vow).toContainText('Тройной разрез');await expect(vow.locator('img')).toHaveJSProperty('naturalWidth',768);await page.locator('[data-archive-card="cinnabar_vow"]').click();await expect(page.locator('#dialogTitle')).toHaveText('Киноварный обет');await expect(page.locator('.detail-cost')).toContainText('1 крови');await page.keyboard.press('Escape');expect(await saved(page)).toEqual(initial);expect(errors).toEqual([]);
});

test('audio starts only on request and enabling it never adds a continuous noise loop',async({page})=>{
  await page.addInitScript(()=>{window.__audioSources=[];const original=AudioContext.prototype.createBufferSource;AudioContext.prototype.createBufferSource=function(){const source=original.call(this);window.__audioSources.push(source);return source;};});
  const errors=await ready(page);expect(await page.evaluate(()=>window.__audioSources.length)).toBe(0);await page.keyboard.press('m');await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed','true');await page.waitForTimeout(600);expect(await page.evaluate(()=>window.__audioSources.some(s=>s.loop))).toBe(false);await page.keyboard.press('m');await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed','false');expect(errors).toEqual([]);
});
