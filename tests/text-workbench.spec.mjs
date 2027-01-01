import {test,expect} from '@playwright/test';
import {watchErrors} from './support/browser.mjs';
const KEY='lacurada.dialogue-style.v2',PREFS='lacurada.print-preferences.v2';
const PAIRS=[['amber-wine','#F7B538','#780116'],['mist-cobalt','#EDF1F5','#0145F2'],['gold-forest','#FEC700','#02462E'],['citron-charcoal','#C3D809','#222022'],['paper-crimson','#EFEDE6','#CD0000']];
const saved=page=>page.evaluate(()=>window.__storyCheck.saved());
async function story(page,motion=false){
  await page.emulateMedia({reducedMotion:motion?'no-preference':'reduce'});
  await page.goto(`/tests/fixtures/story.html?${motion?'motion=1':''}`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__storyCheck?.ready);
}

test('all five proposed palettes, typography and local text glass persist without answering or changing the match',async({page})=>{
  test.setTimeout(20_000);const errors=watchErrors(page);await story(page,true);const before=await saved(page);
  await page.locator('#btnTextLab').click();await expect(page.locator('#textWorkbench')).toBeVisible();
  await expect(page.locator('#btnTextLab')).toHaveAttribute('aria-expanded','true');
  expect(await page.locator('#app').evaluate(n=>n.inert)).toBe(false);
  for(const[id,ink,edge]of PAIRS){
    await page.locator(`#textWorkbench [data-text-palette="${id}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('data-text-palette',id);
    const active=await page.locator('.visit-story .visit-speech').evaluate(n=>{const s=getComputedStyle(n);return{colour:s.color,edge:s.webkitTextStrokeColor,font:s.fontFamily};});
    const rgb=hex=>`rgb(${[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')})`;
    expect(active).toMatchObject({colour:rgb(ink),edge:rgb(edge)});expect(active.font).toContain('Neucha');
    expect(await saved(page)).toEqual(before);
  }
  await page.locator('[data-text-setting="size"]').fill('38');
  await page.locator('[data-text-setting="leading"]').fill('1.34');
  await page.locator('[data-text-setting="outline"]').fill('0.8');
  await page.locator('[data-text-setting="shadow"]').fill('0');
  await expect(page.locator('.visit-story .visit-speech')).toHaveCSS('font-size','38px');
  await expect(page.locator('.visit-story .visit-speech')).toHaveCSS('text-shadow','none');
  await expect(page.locator('.visit-story .visit-speech')).toHaveCSS('-webkit-text-stroke-width','0.8px');
  await page.locator('[data-text-setting="motion"]').selectOption('off');await expect(page.locator('.visit-story .type-glyph')).toHaveCount(0);
  await page.locator('[data-text-setting="motion"]').selectOption('expressive');expect(await page.locator('.visit-story .type-glyph').count()).toBeGreaterThan(15);
  await expect(page.locator('[data-room-look],[data-text-setting="roomGrade"]')).toHaveCount(0);
  await page.locator('[data-text-setting="backdrop"]').fill('0.65');await page.locator('[data-text-setting="blur"]').fill('9');
  expect(await page.evaluate(()=>getComputedStyle(document.querySelector('.visit-story'),'::before').backdropFilter)).toContain('blur(9px)');
  const typography=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
  expect(typography).toMatchObject({palette:'paper-crimson',size:38,leading:1.34,outline:.8,shadow:0,motion:'expressive',backdrop:.65,blur:9});expect(await saved(page)).toEqual(before);
  await page.keyboard.press('Escape');await expect(page.locator('#textWorkbench')).toBeHidden();await expect(page.locator('#btnTextLab')).toBeFocused();
  await page.locator('#btnMainMenu').click();await page.locator('#startVisit').click();expect(await saved(page)).toEqual(before);
  await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>window.__storyCheck?.ready);
  await expect(page.locator('html')).toHaveAttribute('data-text-palette','paper-crimson');await expect(page.locator('.visit-story .visit-speech')).toHaveCSS('font-size','38px');
  expect(await saved(page)).toEqual(before);expect(errors).toEqual([]);
});

test('the debugger stays usable in the native welcome layer and Escape closes only the tools, not the conversation',async({page})=>{
  test.setTimeout(15_000);const errors=watchErrors(page);await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});await page.goto('/tests/fixtures/menu.html?stage=welcome',{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__menuCheck?.ready);
  const before=await page.evaluate(()=>window.__menuCheck.saved()),dialog=page.locator('#codexDialog');
  await dialog.locator('[data-open-text-lab]').click();await expect(dialog.locator('#textWorkbench')).toBeVisible();
  await dialog.locator('[data-text-palette="gold-forest"]').click();await expect(dialog.locator('.visit-speech')).toHaveCSS('color','rgb(254, 199, 0)');
  await page.keyboard.press('Escape');await expect(page.locator('#textWorkbench')).toBeHidden();await expect(page.locator('#visitBegin')).toBeVisible();
  await expect(dialog).toHaveAttribute('open','');
  expect(await page.evaluate(()=>window.__menuCheck.saved())).toEqual(before);
  await dialog.locator('[data-open-text-lab]').click();await dialog.locator('[data-main-menu]').click();
  await expect(page.locator('#textWorkbench')).toBeHidden();await expect(page.locator('#startVisit')).toBeVisible();
  await page.locator('#startVisit').click();await expect(page.locator('#visitBegin')).toBeVisible();
  expect(await page.evaluate(()=>window.__menuCheck.saved())).toEqual(before);expect(errors).toEqual([]);
});

test('every authored exchange fits without scrolling at desktop, phone and short landscape sizes, including extreme live settings',async({page})=>{
  test.setTimeout(20_000);const errors=watchErrors(page);await story(page);
  for(const[width,height]of[[1440,900],[1184,865],[390,844],[320,568],[844,390]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>new Promise(requestAnimationFrame));
    const failures=await page.evaluate(async()=>{
      const {StoryConversation}=await import('/src/ui/StoryConversation.ts'),{VISIT_STORY}=await import('/src/game/visitStory.ts'),{saveTextStyle,DEFAULT_TEXT_STYLE}=await import('/src/ui/textStyle.ts');
      const host=document.createElement('div');document.body.appendChild(host);const display=new StoryConversation(host,()=>false),failures=[];
      for(const style of[DEFAULT_TEXT_STYLE,{...DEFAULT_TEXT_STYLE,size:48,leading:1.6,width:.65}]){
        saveTextStyle(style);
        for(const beat of VISIT_STORY){
          display.show(beat);const root=display.element,r=root.getBoundingClientRect(),reply=root.querySelector('.response-label'),font=parseFloat(getComputedStyle(reply).fontSize);
          if(r.bottom>innerHeight-10 || r.x<0 || r.right>innerWidth || root.querySelector('.conversation-layout').scrollHeight>root.querySelector('.conversation-layout').clientHeight+1 || root.dataset.textFits!=='true' || font<22)failures.push({node:beat.id,requested:style.size,font,bottom:r.bottom,width:innerWidth,height:innerHeight});
        }
      }
      display.dispose();host.remove();saveTextStyle({...DEFAULT_TEXT_STYLE});return failures;
    });
    expect(failures,`${width}×${height}`).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('the orange glowing halftone logo has no decorative captions and the useful menu still fits a small screen',async({page})=>{
  test.setTimeout(12_000);const errors=watchErrors(page);await story(page);await page.locator('#btnMainMenu').click();
  for(const[width,height]of[[1184,865],[320,568]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>new Promise(requestAnimationFrame));
    const logo=page.locator('.front-logo');await expect(logo).toHaveAccessibleName('Lacurada');
    const ink=await logo.evaluate(n=>{const r=n.getBoundingClientRect(),letter=n.querySelector('.logo-letter');return{left:r.left,right:r.right,glow:getComputedStyle(n).filter,fill:getComputedStyle(letter).backgroundImage,dots:getComputedStyle(letter,'::after').backgroundImage};});
    expect(ink.left).toBeGreaterThan(0);expect(ink.right).toBeLessThan(width);expect(ink.glow).toContain('drop-shadow');expect(ink.fill).toContain('linear-gradient');expect(ink.dots).toContain('radial-gradient');
    await expect(page.locator('.front-menu .front-eyebrow,.front-invitation,.front-footnote,.front-arrow')).toHaveCount(0);
    for(const id of['startVisit','newGame','replayPrologue','frontSettings'])await expect(page.locator(`#${id}`)).toBeInViewport();
    if(process.env.CAPTURE_REVIEW)await page.screenshot({path:`.artifacts/orange-halftone-menu-${width}.png`});
  }
  expect(errors).toEqual([]);
});

test('the first-person introduction also uses animated Neucha and plain manual controls without reading arrows',async({page})=>{
  test.setTimeout(12_000);const errors=watchErrors(page);await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/tests/fixtures/menu.html?stage=playing',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__menuCheck?.ready);
  await page.evaluate(async()=>{const p=await import('/src/preferences.ts');p.savePreferences({...p.readPreferences(),reducedMotion:false});void window.__menuCheck.front.prologue();});
  const text=page.locator('.story-text');await expect(text).toContainText('Сестра моей мамы — маг Морана');
  expect(await text.locator('.type-glyph').count()).toBeGreaterThan(20);await expect(text).toHaveCSS('font-family','Neucha, cursive');
  await page.keyboard.press('Space');await expect(text).toHaveAttribute('data-reveal','complete');await expect(page.locator('#frontDoor')).toHaveAttribute('data-story-page','0');
  await page.keyboard.press('Space');await expect(page.locator('#frontDoor')).toHaveAttribute('data-story-page','1');
  await expect(page.locator('#prologueNext')).toHaveText('Дальше');await expect(page.locator('#prologueBack')).toHaveText('Назад');expect(errors).toEqual([]);
});


test('replies use real spaces with no underline/helper caption; denser local glass remains adjustable',async({page})=>{
  test.setTimeout(15000);const errors=watchErrors(page);await story(page);
  await page.locator('[data-story-continue]').click();await expect(page.locator('.visit-story')).toHaveAttribute('data-story-node','potion.rhetorical');
  await page.locator('[data-story-continue]').click();await expect(page.locator('.visit-story')).toHaveAttribute('data-story-node','potion.choice');
  await expect(page.locator('.response-invitation')).toHaveCount(0);
  const replies=page.locator('.visit-story .conversation-response');expect(await replies.count()).toBeGreaterThan(0);
  for(let i=0;i<await replies.count();i++){
    const reply=replies.nth(i);await reply.focus();
    const view=await reply.evaluate(n=>{const label=n.querySelector('.response-label'),flow=label.querySelector('.type-flow')??label;return{text:flow.textContent,decoration:getComputedStyle(label).textDecorationLine,parts:[...label.querySelectorAll('.type-word,.type-glyph')].map(p=>getComputedStyle(p).textDecorationLine)};});
    expect(view.text).toMatch(/\S[ \u00a0]\S/);expect(view.text).not.toContain('_');expect(view.decoration).toBe('none');expect(view.parts.every(s=>s==='none')).toBe(true);
  }
  const glass=await page.locator('.visit-story').evaluate(n=>{const s=getComputedStyle(n,'::before');return{opacity:s.opacity,filter:s.backdropFilter};});
  expect(Number(glass.opacity)).toBeCloseTo(.62);expect(glass.filter).toContain('blur(6px)');expect(glass.filter).toContain('brightness(0.78)');
  expect(errors).toEqual([]);
});
