import { test, expect } from '@playwright/test';
import { handPoint, handAligned, clickHand, idle, viewReady, layoutReady, watchErrors } from './support/browser.mjs';
const KEY='lacurada.aunt-visit.v1';
async function visit(page,{normal=false,begin=true}={}){
  const errors=watchErrors(page);await page.emulateMedia({reducedMotion:normal?'no-preference':'reduce'});
  await page.goto('/',{waitUntil:'networkidle'});await expect(page.locator('body')).toHaveClass(/ready/,{timeout:90_000});
  if(begin)await page.locator('#visitBegin').click();await idle(page);await layoutReady(page);return errors;
}
async function typographyFixture(page,count=4){
  // Strict, explicit collection/hand fixtures, not claimed played victories.
  const result=await page.evaluate(async({key,count})=>{
    const[{VisitSession,parseVisit,auntOpponent},{CARDS,STARTER_IDS,deckEntry},{CombatEngine},{mulberry32}]=await Promise.all([import('/src/game/visitSession.ts'),import('/src/game/cards.ts'),import('/src/game/combatEngine.ts'),import('/src/game/types.ts')]);
    const card=Object.values(CARDS).find(c=>c.name==='Служительница святыни'),s=new VisitSession(4242).snapshot();
    s.deck=[card.id,...STARTER_IDS,...Object.keys(CARDS).filter(id=>id!==card.id&&!STARTER_IDS.includes(id))].slice(0,Math.max(8,count));
    s.owned=[...STARTER_IDS,...s.deck.filter(id=>!STARTER_IDS.includes(id))];s.wins=s.owned.length-8;s.round=s.wins+1;s.stage='playing';s.battleDeck=s.deck.map(deckEntry);
    const rng=mulberry32(4242),engine=new CombatEngine({deck:s.battleDeck,enemy:auntOpponent(s.round),openingHand:[card.id,'hero_gravedigger','hero_paladin']},rng);engine.startCombat();
    if(count>4)engine.hand.push(...engine.drawPile.splice(0,count-engine.hand.length));
    s.combat=engine.snapshot();s.rngState=rng.state;
    if(!parseVisit(s))throw new Error('Invalid typography fixture');localStorage.setItem(key,JSON.stringify(s));return {id:card.id,uid:s.combat.hand.find(c=>c.defId===card.id).uid,uids:s.combat.hand.map(c=>c.uid)};
  },{key:KEY,count});
  await page.reload({waitUntil:'networkidle'});await expect(page.locator('body')).toHaveClass(/ready/,{timeout:90_000});await idle(page);await layoutReady(page);return result;
}
const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));

test('conversation uses interruptible word motion, staggered replies and the real album/start actions',async({page})=>{
  const errors=await visit(page,{normal:true,begin:false}),dialog=page.locator('.conversation-dialog');
  await expect(dialog.locator('.type-word').first()).toBeVisible();await expect(dialog.locator('.conversation-response')).toHaveCount(4);
  expect(await dialog.evaluate(n=>{const s=getComputedStyle(n);return {border:s.borderTopWidth,background:s.backgroundColor};})).toEqual({border:'0px',background:'rgba(0, 0, 0, 0)'});
  await page.locator('[data-aunt-topic="cards"]').click();await expect(dialog.locator('.visit-speech')).toContainText('повторов не будет');
  const skip=dialog.locator('[data-finish-reveal]');if(await skip.isVisible())await skip.click();await expect(dialog).toHaveAttribute('data-reveal','complete');
  expect(await dialog.evaluate(n=>n.getAnimations({subtree:true}).filter(a=>a.effect?.target?.classList?.contains('type-word')).every(a=>a.playState==='finished'))).toBe(true);
  await page.screenshot({path:'.artifacts/conversation-final-desktop.png',timeout:90_000});
  await page.locator('#visitAlbum').click();await expect(page.locator('.collection-card[data-collected]')).toHaveCount(8);await page.locator('#collectionBack').click();
  await page.locator('#visitBegin').click();await idle(page);await expect(page.locator('#hand .hcard')).toHaveCount(4);expect(errors).toEqual([]);
});

test('kinetic speech is complete for screen readers, keyboard-skippable and responds to an OS motion-preference change',async({page})=>{
  // Slow only the type reveal so an interruption is deterministic, even under
  // software WebGL. No game/camera timing or input is replaced.
  await page.addInitScript(()=>{
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(...args){const a=animate.apply(this,args);if(this.classList.contains('type-word'))a.playbackRate=.03;return a;};
  });
  const errors=await visit(page,{normal:true,begin:false}),dialog=page.locator('.conversation-dialog');
  await expect(dialog).toHaveAttribute('data-reveal','playing');
  const speech=await dialog.locator('.visit-speech .sr-only').textContent();
  expect(await dialog.locator('.visit-speech').ariaSnapshot()).toContain(speech);
  await expect(dialog.locator('.visit-speech .type-flow')).toHaveAttribute('aria-hidden','true');
  await dialog.locator('[data-finish-reveal]').focus();await page.keyboard.press('Enter');await expect(dialog).toHaveAttribute('data-reveal','complete');
  await page.locator('[data-aunt-topic="candles"]').click();await expect(dialog).toHaveAttribute('data-reveal','playing');
  await page.emulateMedia({reducedMotion:'reduce'});await expect(dialog).toHaveAttribute('data-reveal','complete');
  // The 0.01ms CSS arrival/focus transitions settle on the next compositor
  // frame; the WAAPI sentence and replies have already been finished above.
  await expect.poll(()=>dialog.evaluate(n=>n.getAnimations({subtree:true}).every(a=>a.playState==='finished'))).toBe(true);
  await page.locator('#visitBegin').click();await idle(page);await expect(page.locator('dialog[open]')).toHaveCount(0);expect(errors).toEqual([]);
});

test('payment help returns on hover and selection, explains free/bone/blood prices and updates the actual sacrifice plan',async({page})=>{
  const errors=await visit(page),s=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY),[huntress,digger,,ember]=s.combat.hand,tip=page.locator('#tooltip');
  for(const [card,kind,label] of[[huntress,'blood','НУЖНЫ ЖЕРТВЫ'],[digger,'bones','БЕЗ ЖЕРТВ · ЗА КОСТИ'],[ember,'free','БЕЗ ЖЕРТВ']]){
    const p=await handPoint(page,card.uid);await page.mouse.move(p.x,p.y);await expect(tip).toBeVisible();await expect(tip).toHaveAttribute('data-kind',kind);await expect(tip.locator('.guide-label')).toHaveText(label);
    const geometry=await page.evaluate(()=>({tip:document.querySelector('#tooltip').getBoundingClientRect().toJSON(),cards:[...document.querySelectorAll('#hand .card-registration')].map(n=>n.getBoundingClientRect().toJSON())}));
    for(const cardBox of geometry.cards)expect(overlap(geometry.tip,cardBox),'help is outside the real stock').toBe(0);
  }
  await clickHand(page,ember.uid);await viewReady(page,'field');await expect(tip).toHaveAttribute('data-kind','free');await page.locator('[data-place="1"]').click();await idle(page);await viewReady(page,'seated');
  await clickHand(page,huntress.uid);await viewReady(page,'field');await expect(tip.locator('.guide-progress')).toContainText('0 / 1');
  await page.locator(`[data-unit-uid="${ember.uid}"]`).click();await expect(tip.locator('.guide-progress')).toContainText('1 / 1');
  await page.keyboard.press('Backspace');await viewReady(page,'seated');await expect(tip).toBeHidden();expect(errors).toEqual([]);
});

test('the reported shrine servant is a full sharp print; its fixed stack order never changes during extraction or return',async({page})=>{
  test.setTimeout(180_000);const errors=await visit(page,{normal:true,begin:false}),fixture=await typographyFixture(page),uid=fixture.uid;
  await page.evaluate(uid=>{window.__stackFrames=[];const s=window.__lacuradaScene;s.onAfterRenderObservable.add(()=>{const m=s.getMeshByName(`visualNode:${uid}`);if(m)window.__stackFrames.push({lift:m.position.y,order:m.alphaIndex});});},uid);
  const p=await handPoint(page,uid);await page.mouse.move(p.x,p.y);await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y>1.78,uid);
  const print=await page.evaluate(async uid=>{
    const scene=window.__lacuradaScene,m=scene.getMeshByName(`visualNode:${uid}`),[{heldTitle,cardPrintFonts},{CARDS}]=await Promise.all([import('/src/scene/HeldCardTexture.ts'),import('/src/game/cards.ts')]);await cardPrintFonts();
    const ctx=document.createElement('canvas').getContext('2d'),titles=Object.values(CARDS).map(c=>({id:c.id,name:c.name,...heldTitle(ctx,c.name)}));
    return {size:m.material.diffuseTexture.getSize(),titles,faces:[...document.querySelectorAll('#hand .card-registration')].map(n=>n.getBoundingClientRect().toJSON())};
  },uid);
  expect(print.size).toEqual({width:1024,height:1536});
  for(const title of print.titles){expect(title.lines.join(' ')).toBe(title.name);expect(title.lines.length).toBeLessThanOrEqual(2);expect(title.top+title.lines.length*title.lineHeight).toBeLessThanOrEqual(612.01);}
  const title=print.titles.find(t=>t.id===fixture.id);expect(title.lines).toEqual(['Служительница','святыни']);
  expect(print.faces[0].top).toBeGreaterThan(100);for(const neighbour of print.faces.slice(1))expect(print.faces[0].bottom,'the entire reading pose clears the fan, including title and stats').toBeLessThan(neighbour.top);
  await page.screenshot({path:'.artifacts/hand-shrine-servant-final.png',timeout:90_000});
  await page.mouse.move(720,160);await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y<.005,uid);
  const frames=await page.evaluate(()=>window.__stackFrames);expect(frames.length).toBeGreaterThan(3);expect(frames.every(f=>f.order===2),'not a single layer promotion or delayed demotion').toBe(true);
  await clickHand(page,uid);await viewReady(page,'field');await page.keyboard.press('Backspace');await viewReady(page,'seated');expect(errors).toEqual([]);
});

test('distant slots carry a contrast keyline and wider inlay in all three real rows',async({page})=>{
  const errors=await visit(page),ink=await page.evaluate(()=>{
    const mesh=window.__lacuradaScene.getMeshByName('Twelve marks in the actual wood'),texture=mesh.material.diffuseTexture,ctx=texture.getContext();
    const sample=(x,y)=>[...ctx.getImageData(x*2,y*2,1,1).data];
    return {group:mesh.renderingGroupId,queue:sample(35,100),enemy:sample(35,370),player:sample(35,650)};
  });
  expect(ink.group).toBe(0);for(const row of['queue','enemy','player'])expect(ink[row][3],`${row}: not a nearly transparent hairline`).toBeGreaterThan(180);
  await page.locator('#lookQueue').click();await viewReady(page,'queue');await page.screenshot({path:'.artifacts/table-slots-final.png',timeout:90_000});expect(errors).toEqual([]);
});

test.describe('narrow conversation and touch help',()=>{
  test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  test('offers readable replies without motion when reduced, and touch selection also explains payment',async({page})=>{
    const errors=await visit(page,{begin:false}),dialog=page.locator('.conversation-dialog');await expect(dialog).toHaveAttribute('data-reveal','complete');await expect(dialog.locator('.type-word')).toHaveCount(0);
    await page.screenshot({path:'.artifacts/conversation-final-mobile.png',timeout:90_000});await page.locator('#visitBegin').tap();await idle(page);await layoutReady(page);
    const uid=Number(await page.locator('#hand [data-card-id="hero_huntress"]').getAttribute('data-uid'));await clickHand(page,uid,{touch:true});await viewReady(page,'field');
    await expect(page.locator('#tooltip')).toBeVisible();await expect(page.locator('#tooltip .guide-label')).toHaveText('НУЖНЫ ЖЕРТВЫ');await page.locator('#btnCancelPlacement').tap();await viewReady(page,'seated');
    expect(await page.evaluate(()=>[scrollX,scrollY,document.documentElement.scrollWidth])).toEqual([0,0,390]);expect(errors).toEqual([]);
  });
});

for(const[width,height]of[[320,568],[390,844]])test(`a full long-title reading pose and its price never cover one another at ${width}×${height}`,async({page})=>{
  test.setTimeout(180_000);await page.setViewportSize({width,height});const errors=await visit(page,{begin:false}),{uid}=await typographyFixture(page),card=page.locator(`#hand [data-uid="${uid}"]`);
  await card.focus();await expect(card).toHaveClass(/raised/);await handAligned(page,uid);
  const geometry=await page.evaluate(uid=>{
    const face=document.querySelector(`#hand [data-uid="${uid}"] .card-registration`),tip=document.querySelector('#tooltip');
    return {face:face.getBoundingClientRect().toJSON(),tip:tip.getBoundingClientRect().toJSON(),ribbon:tip.dataset.ribbon,cards:[...document.querySelectorAll('#hand .card-registration')].filter(n=>n!==face).map(n=>n.getBoundingClientRect().toJSON())};
  },uid);
  expect(geometry.face.left).toBeGreaterThan(0);expect(geometry.face.right).toBeLessThan(width);expect(geometry.face.top).toBeGreaterThan(115);expect(geometry.face.height).toBeGreaterThan(275);
  for(const neighbour of geometry.cards)expect(geometry.face.bottom).toBeLessThan(neighbour.top-5);
  for(const face of[geometry.face,...geometry.cards])expect(overlap(geometry.tip,face),'no explanatory text on held art').toBe(0);
  expect(geometry.ribbon).toBe('true');await expect(page.locator('#tooltip .guide-label')).toHaveText('НУЖНЫ ЖЕРТВЫ');
  await page.screenshot({path:`.artifacts/hand-guide-final-${width}x${height}.png`,timeout:90_000});
  await page.keyboard.press('Enter');await viewReady(page,'field');await expect(card).toHaveAttribute('aria-pressed','true');await page.keyboard.press('Backspace');await viewReady(page,'seated');await expect(page.locator('#tooltip')).toBeHidden();expect(errors).toEqual([]);
});


test('short landscape payment stays above every sacrifice and lane, with an unobstructed cancel action',async({page})=>{
  test.setTimeout(180_000);await page.setViewportSize({width:640,height:360});const errors=await visit(page,{begin:false}),{uid}=await typographyFixture(page);
  await page.locator('#btnBrand').hover();await page.keyboard.press('4');await viewReady(page,'field');await page.keyboard.press('a');await idle(page);await viewReady(page,'seated');
  await page.keyboard.press('1');await viewReady(page,'field');const tip=page.locator('#tooltip');await expect(tip).toHaveAttribute('data-ribbon','true');
  const boxes=await page.evaluate(()=>({tip:document.querySelector('#tooltip').getBoundingClientRect().toJSON(),cancel:document.querySelector('#btnCancelPlacement').getBoundingClientRect().toJSON(),targets:[...document.querySelectorAll('#board [data-place], #board [data-side="player"]')].map(n=>n.getBoundingClientRect().toJSON())}));
  expect(boxes.targets).toHaveLength(4);expect(boxes.tip.top).toBeGreaterThanOrEqual(0);expect(boxes.tip.bottom).toBeLessThan(42);
  for(const target of[...boxes.targets,boxes.cancel])expect(overlap(boxes.tip,target),'neither an empty line nor its sacrifice is behind payment text').toBe(0);
  await page.locator('#board [data-side="player"]').click();await expect(tip.locator('.guide-short')).toContainText('1 / 1');
  await page.screenshot({path:'.artifacts/guide-landscape-final.png',timeout:90_000});
  await page.locator('#btnCancelPlacement').click();await viewReady(page,'seated');await expect(tip).toBeHidden();await expect(page.locator('#btnBrand')).toBeVisible();
  await expect(page.locator(`#hand [data-uid="${uid}"]`)).toHaveAttribute('aria-pressed','false');expect(errors).toEqual([]);
});

test('a dense narrow fan keeps a stationary hover and fixed physical layers through both edge-card returns',async({page})=>{
  test.setTimeout(180_000);await page.setViewportSize({width:390,height:844});const errors=await visit(page,{begin:false}),{uids}=await typographyFixture(page,17);
  await page.locator('#btnBrand').hover();await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(uids=>{window.__denseFrames=[];window.__lacuradaScene.onAfterRenderObservable.add(()=>{
    window.__denseFrames.push(uids.map(uid=>{const m=window.__lacuradaScene.getMeshByName(`visualNode:${uid}`);return {uid,y:m.position.y,order:m.alphaIndex,raised:document.querySelector(`#hand [data-uid="${uid}"]`).classList.contains('raised')};}));
  });},uids);
  for(const index of[0,uids.length-1]){
    const uid=uids[index],point=await handPoint(page,uid);await page.mouse.move(point.x,point.y);
    // Do not move the cursor to rescue focus: require six rendered, settled
    // frames in the actual reading pose while the original pointer stays put.
    await page.waitForFunction(uid=>{
      const frames=window.__denseFrames.slice(-6).map(frame=>frame.find(f=>f.uid===uid));if(frames.length<6||frames.some(f=>!f.raised||f.y<1))return false;
      const face=document.querySelector(`#hand [data-uid="${uid}"] .card-registration`),r=face.getBoundingClientRect(),others=[...document.querySelectorAll('#hand .card-registration')].filter(n=>n!==face).map(n=>n.getBoundingClientRect());
      return Math.max(...frames.map(f=>f.y))-Math.min(...frames.map(f=>f.y))<.002 && r.left>0 && r.right<innerWidth && r.top>115 && r.bottom<Math.min(...others.map(r=>r.top))-5;
    },uid).catch(async error=>{
      console.error(JSON.stringify(await page.evaluate(uid=>({uid,frames:window.__denseFrames.slice(-6),cards:[...document.querySelectorAll('#hand .hcard')].map(n=>({uid:n.dataset.uid,raised:n.classList.contains('raised'),face:n.querySelector('.card-registration').getBoundingClientRect().toJSON()}))}),uid)));
      await page.screenshot({path:'.artifacts/hand-dense-error.png',timeout:90_000});throw error;
    });await handAligned(page,uid);
    const print=await page.evaluate(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).material.diffuseTexture.getSize(),uid);expect(print).toEqual({width:1024,height:1536});
    if(index===0)await page.screenshot({path:'.artifacts/hand-dense-mobile-final.png',timeout:90_000});
    await page.locator('#btnBrand').hover();await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y<.005,uid);
  }
  const frames=await page.evaluate(()=>window.__denseFrames);expect(frames.length).toBeGreaterThan(12);
  for(const frame of frames)for(const[index,card]of frame.entries())expect(card.order,'no height-based layer change, even partway through a return').toBe(index*4+2);
  expect(errors).toEqual([]);
});
