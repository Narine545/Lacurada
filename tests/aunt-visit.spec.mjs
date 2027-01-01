import {enterVisit} from './support/browser.mjs';
import { test, expect } from '@playwright/test';
import { watchErrors, idle, layoutReady, viewReady, clickHand, handPoint } from './support/browser.mjs';
import { coatingDifference } from './support/pixels.mjs';

const KEY='lacurada.aunt-visit.v1';
const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
async function ready(page,{reduced=true,begin=true}={}){
  const errors=watchErrors(page);
  await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
  await page.goto('/',{waitUntil:'networkidle'});await enterVisit(page);
  await expect(page.locator('body')).toHaveClass(/ready/,{timeout:90_000});
  await page.evaluate(()=>document.fonts.ready);
  if(begin)await page.locator('#visitBegin').click();
  await idle(page);await layoutReady(page);
  await page.waitForFunction(()=>[...document.querySelectorAll('#hand .hcard')].every(n=>n.dataset.textureReady==='true'));
  return errors;
}
async function reload(page){
  await page.reload({waitUntil:'networkidle'});await enterVisit(page);await expect(page.locator('body')).toHaveClass(/ready/,{timeout:90_000});await idle(page);await layoutReady(page);
}
async function play(page,uid,lane,sacrifices=[]){
  await clickHand(page,uid);await viewReady(page,'field');
  for(const sacrifice of sacrifices)await page.locator(`[data-unit-uid="${sacrifice}"]`).click();
  await page.locator(`[data-place="${lane}"]`).click();await idle(page);await viewReady(page,'seated');
}
async function ring(page){await page.locator('#lookBalance').click();await viewReady(page,'balance');await page.locator('#endTurn').click();await idle(page);}

/** A targeted late-match fixture, obtained only by legal rules actions. It
 * covers the real final browser action and persistence, not a claimed 193-win
 * browser playthrough. The full rules/director loop has separate unit tests. */
async function beforeWinningAction(page){
  return page.evaluate(async key=>{
    const[{VisitSession,patternForRound,parseVisit},{planTurn},{readStoryPart}]=await Promise.all([import('/src/game/visitSession.ts'),import('/tests/support/reader.ts'),import('/tests/support/visit-story.ts')]);
    const apply=(v,a)=>a.type==='play'?v.play(a.uid,a.lane,a.sacrifices):a.type==='draw'?v.draw(a.pile):v.bell();
    const visit=new VisitSession(4242);visit.begin();readStoryPart(visit); // This physical-card fixture has already read part one; story UI has a dedicated suite.
    for(let turn=0;turn<20;turn++){
      const s=visit.snapshot();
      for(const action of planTurn({...s,depthIndex:patternForRound(s.round)})){
        const before=visit.snapshot(),trial=VisitSession.restore(before);apply(trial,action);
        if(trial.stage==='gift'){
          if(!parseVisit(before))throw new Error('Invalid final-action fixture');localStorage.setItem(key,JSON.stringify(before));return action;
        }
        if(!apply(visit,action).ok)throw new Error('Illegal fixture action');
      }
    }
    throw new Error('Fixture did not reach a win');
  },KEY);
}

test('the default entry is a conversation with the aunt, then a durable eight-card table, not the old campaign',async({page})=>{
  test.setTimeout(180_000);
  const errors=await ready(page,{begin:false}),welcome=await saved(page);
  expect(welcome.stage).toBe('welcome');expect(welcome.owned).toHaveLength(8);expect(welcome.combat.hand).toEqual([]);
  await expect(page.locator('#btnBestiary')).toHaveText('ПОГОВОРИТЬ');await expect(page.locator('#collectionProgress')).toContainText('8');
  await page.locator('[data-aunt-topic="cards"]').click();await expect(page.locator('.visit-speech')).toContainText('Повторов не будет');expect(await saved(page)).toEqual(welcome);
  await page.locator('#visitAlbum').click();await expect(page.locator('.collection-card[data-collected]')).toHaveCount(8);
  const first=page.locator('[data-deck-card]').first();await first.click();await expect(first).toBeChecked();await expect(page.locator('#collectionNote')).toContainText('не меньше 8');
  await page.locator('#collectionBack').click();await expect(page.locator('#visitBegin')).toBeVisible();await page.screenshot({timeout:90_000,path:'.artifacts/visit-welcome-final.png'});
  await page.locator('#visitBegin').click();await idle(page);await expect(page.locator('#hand .hcard')).toHaveCount(4);
  const dealt=await saved(page);expect(dealt.stage).toBe('playing');expect(dealt.combat.started).toBe(true);
  await reload(page);expect(await saved(page)).toEqual(dealt);await expect(page.locator('#btnMusic')).toHaveAttribute('aria-pressed','false');
  expect(await page.evaluate(()=>localStorage.getItem('lacurada.descent.v1'))).toBeNull();expect(errors).toEqual([]);
});

test('the whole raised face selects and cancels, and held stock actually occludes vivid table ink',async({page})=>{
  const errors=await ready(page),initial=await saved(page),uid=initial.combat.hand[0].uid,card=page.locator(`#hand [data-uid="${uid}"]`);
  await card.hover();await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y>.91,uid);
  const clickFace=async()=>{const p=await card.locator('.card-registration > i').evaluateAll(nodes=>{const q=nodes.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y};});return{x:q[0].x*.55+q[1].x*.25+q[3].x*.2,y:q[0].y*.55+q[1].y*.25+q[3].y*.2};});await page.mouse.click(p.x,p.y);};
  await clickFace();await viewReady(page,'field');await expect(card).toHaveAttribute('aria-pressed','true');expect(await saved(page)).toEqual(initial);
  await clickFace();await viewReady(page,'seated');await expect(card).toHaveAttribute('aria-pressed','false');
  await page.keyboard.press('1');await viewReady(page,'field');await page.keyboard.press('Backspace');await viewReady(page,'seated');expect(await saved(page)).toEqual(initial);
  await expect(page.locator('#btnCancelPlacement')).toBeHidden();await expect(page.locator('#tooltip')).toBeHidden();
  await card.hover();await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y>.91,uid);
  const quad=await card.locator('.card-registration > i').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y};}));
  const center={x:quad.reduce((a,p)=>a+p.x,0)/4,y:quad.reduce((a,p)=>a+p.y,0)/4},inset=quad.map(p=>({x:center.x+(p.x-center.x)*.91,y:center.y+(p.y-center.y)*.91}));
  const before=await page.screenshot();
  await page.evaluate(()=>{const s=window.__lacuradaScene,m=s.getMeshByName('Twelve marks in the actual wood'),t=m.material.diffuseTexture,c=t.getContext();c.fillStyle='#ff00ff';c.fillRect(0,0,c.canvas.width,c.canvas.height);t.update(true);});
  await page.waitForFunction(()=>{const m=window.__lacuradaScene.getMeshByName('Twelve marks in the actual wood');return m.material.diffuseTexture.isReady();});
  const after=await page.screenshot(),difference=coatingDifference(before,after,inset,1440);
  expect(difference.inside,'opaque original card hides the board, including slots').toBeLessThan(10);expect(difference.outside,'the diagnostic table ink really changed').toBeGreaterThan(10_000);
  await page.screenshot({timeout:90_000,path:'.artifacts/visit-hand-occlusion-proof.png'});expect(await page.evaluate(()=>[scrollX,scrollY])).toEqual([0,0]);expect(errors).toEqual([]);
});

test('normal-motion browsing lowers each previous card before the next rises and keeps the raised face interactive',async({page})=>{
  test.setTimeout(180_000);const errors=await ready(page,{reduced:false}),initial=await saved(page),uids=initial.combat.hand.map(c=>c.uid);
  await page.evaluate(()=>{const s=window.__lacuradaScene;window.__browseFrames=[];s.onAfterRenderObservable.add(()=>{window.__browseFrames.push(s.meshes.filter(m=>m.metadata?.handFace && m.position.y>.245).map(m=>m.metadata.handFace));});});
  for(const i of[0,3,1,2,0]){
    const uid=uids[i],p=await handPoint(page,uid);await page.mouse.move(p.x,p.y);
    await page.waitForFunction(uid=>window.__lacuradaScene.getMeshByName(`visualNode:${uid}`).position.y>.91,uid);
    const missed=await page.evaluate(uid=>{
      const node=document.querySelector(`#hand [data-uid="${uid}"]`),q=[...node.querySelectorAll('.card-registration > i')].map(n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y};}),miss=[];
      for(const u of[.1,.5,.9])for(const v of[.1,.35,.65,.9]){
        const x=(q[0].x*(1-u)+q[1].x*u)*(1-v)+(q[3].x*(1-u)+q[2].x*u)*v,y=(q[0].y*(1-u)+q[1].y*u)*(1-v)+(q[3].y*(1-u)+q[2].y*u)*v;
        if(x>0 && x<innerWidth && y>0 && y<innerHeight-30 && document.elementFromPoint(x,y)?.closest('#hand [data-uid]')!==node)miss.push({u,v});
      }return miss;
    },uid);
    expect(missed,'not only the lower edge: top, centre and sides belong to the raised card').toEqual([]);
  }
  expect(await page.evaluate(()=>window.__browseFrames.every(ids=>ids.length<=1))).toBe(true);expect(await saved(page)).toEqual(initial);
  await page.screenshot({timeout:90_000,path:'.artifacts/visit-hover-final.png'});expect(errors).toEqual([]);
});

test('deals and paid placements are physical 3D stock, sacrifices stay behind the hand, and the hanging chain is pulled',async({page})=>{
  test.setTimeout(180_000);const errors=await ready(page,{reduced:false}),opening=await saved(page),[huntress,,,ember]=opening.combat.hand;
  const deals=await page.evaluate(()=>window.__lacuradaScene.metadata.cardMotion);
  expect(deals.filter(f=>f.kind==='deal')).toHaveLength(4);expect(deals.every(f=>f.flip && !f.cancelled)).toBe(true);
  expect(deals.filter(f=>f.kind==='deal' && f.from[0]<-3.5)).toHaveLength(1);await expect(page.locator('#cardFlights > *')).toHaveCount(0);
  const textureIds=()=>page.evaluate(()=>Object.fromEntries(window.__lacuradaScene.meshes.filter(m=>m.metadata?.handFace).map(m=>[m.metadata.handFace,m.material.diffuseTexture.uniqueId])));
  const beforePrints=await textureIds();
  await play(page,ember.uid,2);let state=await saved(page);expect(state.combat.playerBoard[2]?.uid).toBe(ember.uid);
  const afterPrints=await textureIds();for(const uid of state.combat.hand.map(c=>c.uid))expect(afterPrints[uid],"reflow reprints, never blanks or replaces surviving stock").toBe(beforePrints[uid]);
  const landing=await page.evaluate(()=>window.__lacuradaScene.metadata.cardMotion.find(f=>f.kind==='play'));
  expect(landing.contact).toBe(true);expect(landing.flip).toBe(false);expect(landing.to[1]).toBeCloseTo(.049,6);
  await play(page,huntress.uid,2,[ember.uid]);state=await saved(page);expect(state.combat.bones).toBe(1);expect(state.combat.playerBoard[2]?.uid).toBe(huntress.uid);
  expect(await page.evaluate(()=>window.__lacuradaScene.metadata.cardEffects.some(e=>e.kind==='sacrifice' && !e.retained))).toBe(true);
  await page.locator('#lookBalance').click();await viewReady(page,'balance');await page.locator('#endTurn').click();
  await page.waitForFunction(()=>Math.abs(window.__lacuradaScene.metadata.bell.angle)>.03 || window.__lacuradaScene.metadata.bell.pullExtension>.01);
  await idle(page);expect((await saved(page)).combat.turn).toBe(2);
  const props=await page.evaluate(()=>{const s=window.__lacuradaScene;return{candles:s.transformNodes.filter(n=>n.metadata?.lifeCandle).length,links:s.meshes.filter(m=>m.name.startsWith('Ceiling chain:')).length,pull:!!s.getTransformNodeByName('Reachable pull-chain below the bell'),oldScale:s.meshes.some(m=>/balance beam|scale pan|Scale fulcrum/i.test(m.name))};});
  expect(props).toEqual({candles:2,links:29,pull:true,oldScale:false});await expect(page.locator('#damageScale')).not.toBeInViewport();
  await viewReady(page,'decks');await page.locator('#btnDrawSide').click();await idle(page);await viewReady(page,'seated');
  const draw=await page.evaluate(()=>window.__lacuradaScene.metadata.cardMotion.at(-1));expect(draw.kind).toBe('deal');expect(draw.from[0]).toBeLessThan(-3.5);
  await page.screenshot({timeout:90_000,path:'.artifacts/visit-playing-final.png'});expect(errors).toEqual([]);
});

test('a real winning action saves the exact nonduplicate gifts, reload claims once, and the gift enters the next deck',async({page})=>{
  test.setTimeout(180_000);const errors=await ready(page,{begin:false}),action=await beforeWinningAction(page);await reload(page);
  if(action.type==='bell')await ring(page);else if(action.type==='play')await play(page,action.uid,action.lane,action.sacrifices);else throw new Error('A draw cannot win this fixture');
  await expect(page.locator('.visit-gift')).toHaveCount(3);const victory=await saved(page),offer=[...victory.offered];expect(offer.every(id=>!victory.owned.includes(id))).toBe(true);
  await page.screenshot({timeout:90_000,path:'.artifacts/visit-gift-final.png'});await reload(page);expect((await saved(page)).offered).toEqual(offer);
  await page.locator(`[data-gift="${offer[0]}"]`).click();await expect(page.locator('#visitNext')).toBeVisible();const claimed=await saved(page);
  expect(claimed.owned).toEqual([...victory.owned,offer[0]]);expect(claimed.deck.at(-1)).toBe(offer[0]);expect(claimed.offered).toEqual([]);
  await page.locator('#visitBuildDeck').click();const gift=page.locator(`[data-deck-card="${offer[0]}"]`);await expect(gift).toBeChecked();await gift.uncheck();
  expect((await saved(page)).owned).toContain(offer[0]);expect((await saved(page)).deck).toHaveLength(8);await page.locator('#collectionBack').click();
  await page.locator('#visitNext').click();await idle(page);const next=await saved(page);expect(next.round).toBe(2);expect(next.battleDeck.map(c=>c.defId)).not.toContain(offer[0]);
  await reload(page);expect(await saved(page)).toEqual(next);expect(errors).toEqual([]);
});

test('the final unowned card gives one choice, completes the album and still permits another match',async({page})=>{
  test.setTimeout(180_000);const errors=await ready(page,{begin:false}),action=await beforeWinningAction(page);
  // Explicit late-collection fixture: the battle itself was reached by legal
  // rules actions. The album/counters stand in for earlier visits, not 192
  // victories secretly played or claimed by this browser test.
  const last=await page.evaluate(async key=>{
    const[{CARDS,STARTER_IDS},{parseVisit,auntOpponent,VisitSession},{readStoryPart}]=await Promise.all([import('/src/game/cards.ts'),import('/src/game/visitSession.ts'),import('/tests/support/visit-story.ts')]);
    const s=JSON.parse(localStorage.getItem(key)),last=Object.keys(CARDS).find(id=>!STARTER_IDS.includes(id));
    s.owned=Object.keys(CARDS).filter(id=>id!==last);s.wins=192;s.round=193;s.combat.enemyId=auntOpponent(s.round).id;
    const history=VisitSession.restore(s);readStoryPart(history);s.story=history.snapshot().story; // Earlier visits in this explicit fixture also read the plot.
    if(!parseVisit(s))throw new Error('Invalid late-collection fixture');localStorage.setItem(key,JSON.stringify(s));return last;
  },KEY);
  await reload(page);
  if(action.type==='bell')await ring(page);else await play(page,action.uid,action.lane,action.sacrifices);
  await expect(page.locator('.visit-gift')).toHaveCount(1);expect((await saved(page)).offered).toEqual([last]);
  await page.locator(`[data-gift="${last}"]`).click();await expect(page.locator('#visitNext')).toBeVisible();
  const complete=await saved(page);expect(complete.stage).toBe('complete');expect(new Set(complete.owned).size).toBe(201);expect(complete.deck.at(-1)).toBe(last);
  await reload(page);expect(await saved(page)).toEqual(complete);await page.locator('#visitNext').click();await idle(page);
  expect((await saved(page)).stage).toBe('playing');expect((await saved(page)).owned).toHaveLength(201);expect(errors).toEqual([]);
});

test.describe('a touch-only visit',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('keeps the table full-screen, allows a finger summon, bell and right-hand draw without page scrolling',async({page})=>{
    const errors=await ready(page),opening=await saved(page),ember=opening.combat.hand[3];
    await clickHand(page,ember.uid,{touch:true});await viewReady(page,'field');
    await clickHand(page,ember.uid,{touch:true});await viewReady(page,'seated');expect(await saved(page)).toEqual(opening);
    await clickHand(page,ember.uid,{touch:true});await viewReady(page,'field');await page.locator('[data-place="1"]').tap();await idle(page);
    expect((await saved(page)).combat.playerBoard[1]?.uid).toBe(ember.uid);
    await page.locator('#lookBalance').tap();await viewReady(page,'balance');await expect(page.locator('#endTurn')).toBeInViewport();await page.locator('#endTurn').tap();await idle(page);await viewReady(page,'decks');
    for(const id of['#btnDrawMain','#btnDrawSide']){const b=await page.locator(id).boundingBox();expect(b.x).toBeGreaterThan(0);expect(b.x+b.width).toBeLessThan(391);expect(b.y+b.height).toBeLessThan(845);}
    await page.locator('#btnDrawSide').tap();await idle(page);await viewReady(page,'seated');
    await page.locator('#btnArchive').tap();await expect(page.locator('.collection-card[data-collected]')).toHaveCount(8);expect(await page.locator('[data-deck-card]').evaluateAll(nodes=>nodes.every(n=>n.disabled))).toBe(true);await page.locator('#collectionBack').tap();
    expect(await page.evaluate(()=>[scrollX,scrollY,document.documentElement.scrollWidth])).toEqual([0,0,390]);await page.screenshot({timeout:90_000,path:'.artifacts/visit-touch-final.png'});expect(errors).toEqual([]);
  });
});

test('blocked collection storage is explicit and still permits a real match, never a false saved state',async({page})=>{
  await page.addInitScript(key=>{
    const read=Storage.prototype.getItem,write=Storage.prototype.setItem;
    Storage.prototype.getItem=function(name){if(name===key)throw new DOMException('blocked','SecurityError');return read.call(this,name);};
    Storage.prototype.setItem=function(name,value){if(name===key)throw new DOMException('quota','QuotaExceededError');return write.call(this,name,value);};
  },KEY);
  const errors=await ready(page);await expect(page.locator('#saveState')).toHaveText('БЕЗ ЗАПИСИ');
  const uid=Number(await page.locator('#hand [data-card-id="ember"]').getAttribute('data-uid'));await play(page,uid,0);await expect(page.locator('#playerLane0 .lane-unit')).toHaveAttribute('data-unit-uid',String(uid));
  await page.locator('#btnRunInfo').click();await expect(page.locator('.run-setting')).toContainText('коллекция живёт только в этой вкладке');expect(errors).toEqual([]);
});
