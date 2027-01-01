import {test,expect} from '@playwright/test';
import {watchErrors} from './support/browser.mjs';

test('all eight opening album covers preload and decode from small local derivatives',async({page})=>{
  test.setTimeout(20_000);const errors=watchErrors(page);
  await page.goto('/tests/fixtures/card-colour.html',{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__colourCheck?.ready);
  await page.evaluate(async()=>{
    window.__colourCheck.engine.stopRenderLoop();
    const [{STARTER_IDS,cardDef},{warmCardThumbnails},{cardHTML}]=await Promise.all([import('/src/game/cards.ts'),import('/src/scene/textures.ts'),import('/src/ui/CardMarkup.ts')]);
    const cards=STARTER_IDS.map(cardDef);await warmCardThumbnails(cards);
    document.body.innerHTML=cards.map(c=>cardHTML(c,{big:true,eager:true,thumbnail:true})).join('');
  });
  await page.waitForFunction(()=>[...document.querySelectorAll('.hart')].length===8 && [...document.querySelectorAll('.hart')].every(n=>n.complete && n.naturalWidth>0));
  const covers=await page.locator('.hart').evaluateAll(nodes=>nodes.map(n=>({src:n.src,width:n.naturalWidth,height:n.naturalHeight,loading:n.loading})));
  for(const cover of covers){expect(cover.src).toContain('/card-thumbnails/');expect(cover.width).toBeLessThanOrEqual(360);expect(cover.height).toBeLessThanOrEqual(540);expect(cover.loading).toBe('eager');}
  expect(errors).toEqual([]);
});
