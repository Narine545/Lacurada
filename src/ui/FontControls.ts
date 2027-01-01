import {DIALOGUE_FONTS,dialogueFont,fontOptions} from "./dialogueFonts";
import {readTextStyle,saveTextStyle,type TextStyle} from "./textStyle";

export function fontControls(style:TextStyle):string {
  return `<section class="dialogue-font-controls" aria-label="Шрифты разговора">
    <label>Реплика тёти<select data-font-role="font" aria-label="Шрифт тёти">${fontOptions(style.font)}</select></label>
    <p class="font-role-sample font-aunt-sample">Сыграем ещё одну партию?</p>
    <label>Твой ответ<select data-font-role="replyFont" aria-label="Шрифт ответов игрока">${fontOptions(style.replyFont)}</select></label>
    <p class="font-role-sample font-reply-sample">Давай. На этот раз я выиграю.</p>
    <details class="font-specimens"><summary>Сравнить ${DIALOGUE_FONTS.length} шрифтов</summary>
      <label class="font-apply-target">Образец меняет<select data-font-target aria-label="Кому применить образец"><option value="font">Реплику тёти</option><option value="replyFont">Ответ игрока</option></select></label>
      <div class="font-specimen-list">${DIALOGUE_FONTS.map(f=>`<button type="button" data-font-sample="${f.id}" style="--sample-font:${f.family.replaceAll('"','&quot;')}"><small>${f.name} · ${f.note}</small><span>Аа · Ещё одну партию?</span></button>`).join("")}</div>
    </details></section>`;
}
export function syncFontControls(root:HTMLElement,style=readTextStyle()):void {
  for(const input of root.querySelectorAll<HTMLSelectElement>("[data-font-role]"))input.value=style[input.dataset.fontRole as "font"|"replyFont"];
  for(const sample of root.querySelectorAll<HTMLElement>(".font-aunt-sample"))sample.style.fontFamily=dialogueFont(style.font).family;
  for(const sample of root.querySelectorAll<HTMLElement>(".font-reply-sample"))sample.style.fontFamily=dialogueFont(style.replyFont).family;
  for(const group of root.querySelectorAll<HTMLElement>(".dialogue-font-controls")){
    const target=group.querySelector<HTMLSelectElement>("[data-font-target]")!.value as "font"|"replyFont";
    for(const button of group.querySelectorAll<HTMLElement>("[data-font-sample]"))button.setAttribute("aria-pressed",String(button.dataset.fontSample===style[target]));
  }
}
export function bindFontControls(root:HTMLElement):void {
  for(const group of root.querySelectorAll<HTMLElement>(".dialogue-font-controls")){
    group.addEventListener("change",event=>{
      const select=event.target as HTMLSelectElement,key=select.dataset.fontRole;
      if(key)saveTextStyle({...readTextStyle(),[key]:select.value});
      syncFontControls(root);
    });
    group.addEventListener("click",event=>{
      const button=(event.target as Element).closest<HTMLElement>("[data-font-sample]");if(!button)return;
      const key=group.querySelector<HTMLSelectElement>("[data-font-target]")!.value;
      saveTextStyle({...readTextStyle(),[key]:button.dataset.fontSample!});syncFontControls(root);
    });
  }
  syncFontControls(root);
}
