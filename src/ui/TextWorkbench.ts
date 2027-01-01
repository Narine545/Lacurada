import {fontControls,bindFontControls,syncFontControls} from "./FontControls";
import {applyTextStyle,DEFAULT_TEXT_STYLE,paletteTextStyle,readTextStyle,saveTextStyle,TEXT_PALETTES,TEXT_STYLE_EVENT,textContrast,type TextStyle} from "./textStyle";

/** Temporary, nonmodal tools. Edits affect live dialogue, not combat/story
 * state; a native conversation hosts the same panel inside its modal layer. */
export class TextWorkbench {
  readonly element:HTMLElement;
  private abort=new AbortController();
  private previous:HTMLElement|null=null;
  private opened=false;
  constructor(private focusDialogue:()=>void){
    applyTextStyle(readTextStyle());
    this.element=document.createElement("section");this.element.className="text-workbench";this.element.id="textWorkbench";this.element.hidden=true;this.element.tabIndex=-1;
    this.element.setAttribute("aria-label","Настройки текста и читаемости");
    const range=(key:string,label:string,min:number,max:number,step:number)=>`<label class="text-lab-range"><span>${label}</span><output data-text-output="${key}"></output><input type="range" data-text-setting="${key}" min="${min}" max="${max}" step="${step}" aria-label="${label}"/></label>`;
    this.element.innerHTML=`<header><strong>Текст в сцене</strong><button type="button" data-close-text-lab aria-label="Закрыть настройки текста">×</button></header>
      <div class="text-lab-palettes" role="group" aria-label="Палитры реплик и ответов">${TEXT_PALETTES.map((p,i)=>`<button type="button" data-text-palette="${p.id}" title="${p.ink} + ${p.edge}; контраст пары ${textContrast(p.ink,p.edge).toFixed(2)}:1" style="--swatch-ink:${p.ink};--swatch-edge:${p.edge}"><i aria-hidden="true">Аа</i><span>${p.name}</span></button>`).join("")}</div>
      <div class="text-lab-cycle"><button type="button" data-next-text-palette>Следующая палитра</button><button type="button" data-focus-dialogue>К разговору</button></div>
      ${fontControls(readTextStyle())}
      <fieldset class="text-lab-colours"><legend>Цвета</legend>${[["ink","Реплика"],["reply","Ответ"],["edge","Контур"]].map(([key,label])=>`<label><span>${label}</span><input type="color" data-text-colour="${key}" aria-label="${label}: цвет"/><code data-text-code="${key}"></code></label>`).join("")}<button class="text-lab-swap" type="button" data-swap-text-colours>Поменять цвета местами</button></fieldset>
      ${range("size","Размер",22,48,1)}${range("leading","Межстрочный",1.05,1.6,.01)}${range("width","Ширина реплики",.65,.96,.01)}${range("outline","Обводка",0,2,.1)}${range("shadow","Тень",0,1,.05)}
      <label class="text-lab-motion"><span>Анимация букв</span><select data-text-setting="motion"><option value="calm">Спокойная</option><option value="expressive">Выразительная</option><option value="off">Без анимации</option></select></label>
      <fieldset><legend>Мягкая подложка текста</legend>${range("backdrop","Затемнение",0,1,.05)}${range("blur","Размытие",0,16,1)}</fieldset>
      <label class="text-lab-check"><input type="checkbox" data-text-setting="accents"/> Цветовые акценты слов</label>
      <footer><button type="button" data-reset-text-style>Сбросить настройки</button><small data-fit-note></small><small>Шрифты локальны · изменения сохраняются</small></footer>`;
    document.body.appendChild(this.element);bindFontControls(this.element);
    this.element.addEventListener("keydown",event=>{event.stopPropagation();if(event.key==="Escape"){event.preventDefault();this.close();}},{signal:this.abort.signal});
    this.element.addEventListener("click",event=>{
      const target=(event.target as Element).closest<HTMLElement>("button");if(!target)return;
      if(target.hasAttribute("data-close-text-lab")){this.close();return;}
      if(target.dataset.textPalette){saveTextStyle(paletteTextStyle(target.dataset.textPalette,readTextStyle()));return;}
      if(target.hasAttribute("data-next-text-palette")){
        const s=readTextStyle(),i=TEXT_PALETTES.findIndex(p=>p.id===s.palette);saveTextStyle(paletteTextStyle(TEXT_PALETTES[(i+1)%TEXT_PALETTES.length].id,s));return;
      }
      if(target.hasAttribute("data-swap-text-colours")){const s=readTextStyle();saveTextStyle({...s,palette:"custom",ink:s.reply,reply:s.ink});return;}
      if(target.hasAttribute("data-focus-dialogue")){this.focusDialogue();return;}
      if(target.hasAttribute("data-reset-text-style"))saveTextStyle({...DEFAULT_TEXT_STYLE});
    },{signal:this.abort.signal});
    this.element.addEventListener("input",event=>{
      const input=event.target as HTMLInputElement,key=input.dataset.textSetting,colour=input.dataset.textColour;
      if(colour){saveTextStyle({...readTextStyle(),palette:"custom",[colour]:input.value});return;}
      if(key)saveTextStyle({...readTextStyle(),[key]:key==="accents"?input.checked:key==="motion"?input.value:Number(input.value)});
    },{signal:this.abort.signal});
    window.addEventListener(TEXT_STYLE_EVENT,()=>this.sync(),{signal:this.abort.signal});
    window.addEventListener("lacurada:preferences",()=>this.sync(),{signal:this.abort.signal});
    window.addEventListener("lacurada:text-fitted",()=>this.fitNote(),{signal:this.abort.signal});
    this.sync();
  }
  get isOpen():boolean{return this.opened;}
  private sync():void {
    const style=readTextStyle();syncFontControls(this.element,style);
    this.element.querySelectorAll<HTMLButtonElement>("[data-text-palette]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.textPalette===style.palette)));
    for(const key of["ink","reply","edge"] as const){
      this.element.querySelector<HTMLInputElement>(`[data-text-colour="${key}"]`)!.value=style[key];this.element.querySelector(`[data-text-code="${key}"]`)!.textContent=style[key];
    }
    for(const input of this.element.querySelectorAll<HTMLInputElement|HTMLSelectElement>("[data-text-setting]")){
      const key=input.dataset.textSetting!,value=style[key as keyof TextStyle];if(input instanceof HTMLInputElement && input.type==="checkbox")input.checked=Boolean(value);else input.value=String(value);
      const output=this.element.querySelector(`[data-text-output="${key}"]`);
      if(output)output.textContent=key==="size" || key==="outline" || key==="blur"?`${value} px`:key==="width" || key==="shadow" || key==="backdrop"?`${Math.round(Number(value)*100)}%`:Number(value).toFixed(2);
    }
    this.fitNote();
  }
  private fitNote():void {
    const text=document.querySelector<HTMLElement>("dialog[open].conversation-dialog,.visit-story:not([hidden])"),note=this.element.querySelector<HTMLElement>("[data-fit-note]")!;
    const requested=readTextStyle(),size=Number(text?.dataset.fittedSize),leading=Number(text?.dataset.fittedLeading);
    note.hidden=!text || (Math.abs(requested.size-size)<.2 && Math.abs(requested.leading-leading)<.02);
    note.textContent=`По размеру экрана: ${size} px · интервал ${leading.toFixed(2)}`;
  }
  attach(host:HTMLElement):void {if(this.element.parentElement!==host)host.appendChild(this.element);}
  toggle(host:HTMLElement):void {if(this.opened)this.close();else this.open(host);}
  open(host:HTMLElement):void {
    this.previous=document.activeElement instanceof HTMLElement?document.activeElement:null;this.attach(host);this.opened=true;this.element.hidden=false;
    document.body.classList.add("text-lab-open");this.sync();this.element.focus({preventScroll:true});this.notify();
  }
  close():void {
    if(!this.opened)return;this.opened=false;this.element.hidden=true;document.body.classList.remove("text-lab-open");this.attach(document.body);this.notify();
    if(this.previous?.isConnected)this.previous.focus({preventScroll:true});
  }
  private notify():void {
    document.querySelectorAll("[data-open-text-lab]").forEach(b=>b.setAttribute("aria-expanded",String(this.opened)));
    window.dispatchEvent(new Event("lacurada:text-lab-layout"));
  }
  dispose():void {this.close();this.abort.abort();this.element.remove();}
}
