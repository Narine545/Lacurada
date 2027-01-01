import {test,expect} from '@playwright/test';
import {watchErrors} from './support/browser.mjs';

test('nine local Cyrillic fonts compare live, each voice saves separately, and menu settings use the same choice',async({page})=>{
  test.setTimeout(22_000);const errors=watchErrors(page);await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/tests/fixtures/story.html',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__storyCheck?.ready);
  const before=await page.evaluate(()=>window.__storyCheck.saved());
  await page.locator('#btnTextLab').click();const lab=page.locator('#textWorkbench');
  await expect(lab.locator('[data-font-role="font"] option')).toHaveCount(9);
  await lab.locator('[data-font-role="font"]').selectOption('rubik-doodle-shadow');
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('.visit-speech')).toHaveCSS('font-family','"Rubik Doodle Shadow", sans-serif');
  expect(await page.locator('.response-label').first().evaluate(n=>getComputedStyle(n).fontFamily)).toContain('Pangolin');
  await lab.locator('[data-font-role="replyFont"]').selectOption('comfortaa');await page.evaluate(()=>document.fonts.ready);
  expect(await page.locator('.response-label').first().evaluate(n=>getComputedStyle(n).fontFamily)).toContain('Comfortaa');
  await page.keyboard.press('Escape');await page.locator('#btnMainMenu').click();await page.locator('#frontSettings').click();
  await expect(page.locator('#frontDoor [data-font-role="font"]')).toHaveValue('rubik-doodle-shadow');
  await expect(page.locator('#frontDoor [data-font-role="replyFont"]')).toHaveValue('comfortaa');
  await expect(page.locator('#settingRoomGrade,#settingGrain,[data-room-look]')).toHaveCount(0);
  await page.locator('#frontDoor [data-font-role="font"]').selectOption('underdog');
  expect(await page.locator('.front-logo').count()).toBe(0);
  await page.locator('#frontBack').click();await page.locator('#startVisit').click();
  await expect(page.locator('.visit-speech')).toHaveCSS('font-family','Underdog, cursive');
  expect(await page.evaluate(()=>window.__storyCheck.saved())).toEqual(before);expect(errors).toEqual([]);
});

test('all authored beats fit even the widest selectable faces on the smallest supported phone, without scroll, clipping or tiny answers',async({page})=>{
  test.setTimeout(15_000);await page.setViewportSize({width:320,height:568});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/tests/fixtures/story.html',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__storyCheck?.ready);
  const result=await page.evaluate(async()=>{
    const {StoryConversation}=await import('/src/ui/StoryConversation.ts'),{VISIT_STORY}=await import('/src/game/visitStory.ts'),{DIALOGUE_FONTS}=await import('/src/ui/dialogueFonts.ts'),{saveTextStyle,DEFAULT_TEXT_STYLE}=await import('/src/ui/textStyle.ts');
    await Promise.all(DIALOGUE_FONTS.map(f=>document.fonts.load(`400 32px ${f.family.split(',')[0]}`,'Ещё одну партию?')));
    const host=document.createElement('div');document.body.appendChild(host);const display=new StoryConversation(host,()=>false),failures=[];
    for(const font of DIALOGUE_FONTS){
      saveTextStyle({...DEFAULT_TEXT_STYLE,font:font.id,replyFont:font.id,size:48,leading:1.6,width:.65});
      for(const beat of VISIT_STORY){
        display.show(beat);const root=display.element,r=root.getBoundingClientRect(),layout=root.querySelector('.conversation-layout');
        const min=Math.min(...[...root.querySelectorAll('.response-label')].map(n=>parseFloat(getComputedStyle(n).fontSize)));
        if(root.dataset.textFits!=='true' || r.bottom>innerHeight-10 || r.x<0 || r.right>innerWidth || layout.scrollHeight>layout.clientHeight+1 || min<22)failures.push({font:font.id,beat:beat.id,bottom:r.bottom,min});
      }
    }
    display.dispose();host.remove();saveTextStyle(DEFAULT_TEXT_STYLE);return failures;
  });
  expect(result).toEqual([]);
});
