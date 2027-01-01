import {readPreferences} from "../preferences";
import {readSoundMix,type SoundMix} from "../audio/soundMix";
import {PROLOGUE,hasSeenPrologue,rememberPrologue} from "../game/prologue";
import {ConversationMotion} from "./ConversationMotion";
import {applyTextStyle,readTextStyle} from "./textStyle";
import {preferenceControls,bindPreferenceControls} from "./PreferenceControls";

const ROOM=new URL("../assets/visit/Сидит умиротворённо закрыв глаза_new.webp",import.meta.url).href;
interface FrontDoorActions {
  enter(replay:boolean):void;newGame():void;onMix(mix:SoundMix):void;
  hasVisit():boolean;resumeLabel?():string|undefined;hasPendingGift():boolean;hasPendingStory?():boolean;
}
/** The front door is deliberately independent of WebGL. The title and story
 * appear while the heavy room is prepared, not after a silent black boot. */
export class FrontDoor {
  readonly root:HTMLElement;
  private content:HTMLElement;
  private abort=new AbortController();
  private speech:ConversationMotion|null=null;
  private storyResolve:((completed:boolean)=>void)|null=null;
  private page=0;
  private storyInk:HTMLElement|null=null;
  private transition=0;
  private returning=false;
  constructor(private actions:FrontDoorActions) {
    applyTextStyle(readTextStyle());
    this.root=document.createElement("section");this.root.id="frontDoor";this.root.className="front-door";this.root.setAttribute("role","dialog");this.root.setAttribute("aria-modal","true");this.root.setAttribute("aria-label","Lacurada — лавка Мораны");this.root.tabIndex=-1;
    this.root.innerHTML=`<img class="front-matte" src="${ROOM}" alt="" fetchpriority="high"/><div class="front-shade" aria-hidden="true"></div><div class="front-light" aria-hidden="true"></div><div class="front-black" aria-hidden="true"></div><div class="front-content"></div>`;
    this.content=this.root.querySelector(".front-content")!;document.body.appendChild(this.root);
    this.root.addEventListener("keydown",event=>{
      if(event.defaultPrevented)return;
      const stage=this.root.dataset.stage;
      if(event.key==="Escape"){
        event.preventDefault();if(stage==="settings" || stage==="new-game")this.showMenu(this.returning);else if(stage==="story")this.completeStory();else if(stage==="menu" && this.returning)this.actions.enter(false);return;
      }
      if(stage==="story" && !(event.target as Element).closest("button,input,select")){
        if([" ","Enter","ArrowRight"].includes(event.key)){event.preventDefault();this.nextStory();}
        else if(event.key==="ArrowLeft"){event.preventDefault();this.storyPage(Math.max(0,this.page-1));}
      }
      if(event.key==="Tab"){
        const focus=[...this.root.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,[tabindex="0"]')].filter(n=>n.getClientRects().length>0);
        if(!focus.length){event.preventDefault();return;}
        if(event.shiftKey && (document.activeElement===focus[0] || document.activeElement===this.root)){event.preventDefault();focus.at(-1)!.focus();}
        else if(!event.shiftKey && document.activeElement===focus.at(-1)){event.preventDefault();focus[0].focus();}
      }
    },{signal:this.abort.signal});
    this.showMenu(false);
  }
  private stage(name:string):void {
    this.transition++;this.root.getAnimations().forEach(a=>a.cancel());this.speech?.dispose();this.speech=null;this.storyInk=null;
    this.root.hidden=false;this.root.style.opacity="1";this.root.dataset.stage=name;
    if(name!=="arrival")this.root.querySelector<HTMLElement>(".front-black")!.style.opacity="0";
    document.body.classList.add("frontend-active");document.body.style.setProperty("--hud-arrival","0");
    document.getElementById("app")!.inert=true;
  }
  showMenu(returning:boolean):void {
    this.storyResolve?.(false);this.storyResolve=null;this.returning=returning;this.stage("menu");
    const title=Array.from("Lacurada").map((letter,i)=>`<span class="logo-letter" data-ink="${letter}" style="--letter:${i}" aria-hidden="true">${letter}</span>`).join("");
    const resume=returning || this.actions.hasVisit();
    this.content.innerHTML=`<main class="front-menu"><h1 class="front-logo" aria-label="Lacurada">${title}</h1><nav class="front-choices" aria-label="Главное меню"><button id="startVisit" class="front-choice front-primary">${this.actions.resumeLabel?.()??(returning?"Вернуться за стол":resume?"Продолжить визит":"Новая игра")}</button>${resume?'<button id="newGame" class="front-choice">Новая игра</button>':""}<button id="replayPrologue" class="front-choice">Вступление</button><button id="frontSettings" class="front-choice">Настройки</button></nav></main>`;
    this.content.querySelector("#startVisit")!.addEventListener("click",()=>this.actions.enter(false));
    this.content.querySelector("#newGame")?.addEventListener("click",()=>this.confirmNewGame());
    this.content.querySelector("#replayPrologue")!.addEventListener("click",()=>this.actions.enter(true));
    this.content.querySelector("#frontSettings")!.addEventListener("click",()=>this.showSettings());
    this.root.focus({preventScroll:true});
  }
  private confirmNewGame():void {
    this.stage("new-game");const story=this.actions.hasPendingStory?.()===true,gift=this.actions.hasPendingGift(),waiting=story || gift;
    this.content.innerHTML=`<section class="front-confirm" aria-labelledby="frontNewGameTitle"><button id="frontBack" class="front-back">Главное меню</button><p class="front-eyebrow">${story?"РАЗГОВОР ЕЩЁ НЕ ОКОНЧЕН":gift?"ПОДАРОК УЖЕ ЖДЁТ":"С ЧИСТОГО СТОЛА"}</p><h2 id="frontNewGameTitle">${story?"Дослушаем тётю.":gift?"Сначала — твоя карта.":"Начать новую игру?"}</h2><p class="front-confirm-copy">${story?"Партия уже закончилась, но её сюжетный разговор ещё идёт. Сначала закончи разговор: следующая часть не должна затеряться. Подарок за победу, если он есть, уже сохранён и дождётся тебя.":gift?"Ты уже выиграл подарок. Сначала выбери его — затем можно начать новую игру. Ни карта, ни сохранённое предложение не пропадут.":"Текущая партия будет заменена новой раздачей. Сюжет и обучение начнутся с первого дня. Альбом, полученные подарки, состав колоды и общий счёт побед останутся. Ты снова появишься на лесной дорожке перед домом. Вступление можно будет пропустить."}</p><div class="front-confirm-actions"><button id="${waiting?"resumeGift":"confirmNewGame"}" class="front-choice front-primary">${story?"Продолжить разговор":gift?"Выбрать подарок":"Начать новую игру"}</button><button id="cancelNewGame" class="front-choice">Не сейчас</button></div></section>`;
    const back=()=>{this.showMenu(this.returning);this.content.querySelector<HTMLElement>("#newGame")?.focus({preventScroll:true});};
    this.content.querySelector("#frontBack")!.addEventListener("click",back);this.content.querySelector("#cancelNewGame")!.addEventListener("click",back);
    this.content.querySelector("#confirmNewGame")?.addEventListener("click",event=>{(event.currentTarget as HTMLButtonElement).disabled=true;this.actions.newGame();});
    this.content.querySelector("#resumeGift")?.addEventListener("click",()=>this.actions.enter(false));
    this.content.querySelector<HTMLElement>("#cancelNewGame")!.focus({preventScroll:true});
  }
  private showSettings():void {
    this.stage("settings");
    this.content.innerHTML=`<section class="front-settings" aria-labelledby="frontSettingsTitle"><button id="frontBack" class="front-back">Главное меню</button><h2 id="frontSettingsTitle">Настройки</h2><div class="settings-form">${preferenceControls(readPreferences(),readSoundMix())}</div><p class="front-settings-note">Настройки сохраняются сразу. Звук за столом включается отдельно.</p></section>`;
    bindPreferenceControls(this.content,mix=>this.actions.onMix(mix));this.content.querySelector("#frontBack")!.addEventListener("click",()=>this.showMenu(this.returning));
    (this.content.querySelector("#frontBack") as HTMLElement).focus({preventScroll:true});
  }
  prologue():Promise<boolean> {
    this.stage("story");this.storyPage(0);
    return new Promise(resolve=>{this.storyResolve=resolve;});
  }
  private storyPage(index:number):void {
    this.speech?.dispose();this.page=index;const beat=PROLOGUE[index];
    this.content.innerHTML=`<main class="front-story"><div class="story-copy" tabindex="0"><h2>${beat.title}</h2><p class="story-text" data-motion-text>${beat.text}</p></div><nav class="story-controls" aria-label="Вступление"><button id="prologueBack" class="front-back" ${index===0?"disabled":""}>Назад</button><div class="story-progress" aria-label="Фрагмент ${index+1} из ${PROLOGUE.length}">${PROLOGUE.map((_,i)=>`<i class="${i===index?"current":i<index?"read":""}"></i>`).join("")}</div><button id="prologueNext" class="front-choice">${index===PROLOGUE.length-1?"К дому Мораны":"Дальше"}</button></nav><button id="skipPrologue" class="story-skip">Пропустить вступление</button><span class="story-key" aria-hidden="true">ПРОБЕЛ — ДАЛЬШЕ</span></main>`;
    this.storyInk=this.content.querySelector<HTMLElement>(".story-text")!;this.speech=new ConversationMotion(this.storyInk);
    this.content.querySelector("#prologueNext")!.addEventListener("click",()=>this.nextStory());
    this.content.querySelector("#prologueBack")!.addEventListener("click",()=>this.storyPage(Math.max(0,this.page-1)));
    this.content.querySelector("#skipPrologue")!.addEventListener("click",()=>this.completeStory());
    this.content.querySelector(".story-copy")!.addEventListener("click",()=>{if(this.storyInk?.dataset.reveal==="playing")this.speech?.finish();else this.nextStory();});
    this.root.dataset.storyPage=String(index);this.root.focus({preventScroll:true});
    if(!readPreferences().reducedMotion)this.content.querySelector("h2")!.animate([{opacity:0,transform:"translateY(18px)",filter:"blur(5px)"},{opacity:1,transform:"translateY(0)",filter:"blur(0)"}],{duration:850,easing:"cubic-bezier(.16,1,.3,1)"});
  }
  private nextStory():void {
    if(this.storyInk?.dataset.reveal==="playing"){this.speech?.finish();return;}
    if(this.page===PROLOGUE.length-1)this.completeStory();else this.storyPage(this.page+1);
  }
  private completeStory():void {rememberPrologue();this.speech?.finish();const resolve=this.storyResolve;this.storyResolve=null;resolve?.(true);}
  blackout():void {this.stage("arrival");this.content.replaceChildren();this.root.querySelector<HTMLElement>(".front-black")!.style.opacity="1";this.root.focus({preventScroll:true});}
  showCandles():void {this.root.querySelector<HTMLElement>(".front-black")!.style.opacity="0";}
  setHudReveal(value:number):void {document.body.style.setProperty("--hud-arrival",String(value));}
  async hide():Promise<void> {
    const generation=this.transition;
    if(!readPreferences().reducedMotion)await this.root.animate([{opacity:1},{opacity:0}],{duration:380,easing:"ease-out",fill:"forwards"}).finished.catch(()=>{});
    if(generation!==this.transition)return;
    this.root.getAnimations().forEach(a=>a.cancel());this.root.hidden=true;
    document.body.classList.remove("frontend-active");document.body.style.removeProperty("--hud-arrival");document.getElementById("app")!.inert=false;
  }
  error():void {
    this.storyResolve?.(false);this.storyResolve=null;this.stage("error");this.content.innerHTML=`<section class="front-error"><p class="front-eyebrow">СВЕЧИ НЕ ЗАЖГЛИСЬ</p><h2>Лавка пока закрыта.</h2><p>Не удалось открыть трёхмерный стол WebGL. Проверь аппаратное ускорение и попробуй ещё раз. Коллекция осталась в сохранении.</p><button id="frontRetry" class="front-choice">Попробовать ещё раз ↗</button></section>`;
    this.content.querySelector("#frontRetry")!.addEventListener("click",()=>location.reload());this.root.focus();
  }
  dispose():void {this.transition++;this.storyResolve?.(false);this.storyResolve=null;this.speech?.dispose();this.abort.abort();this.root.getAnimations().forEach(a=>a.cancel());this.root.remove();document.body.classList.remove("frontend-active");document.body.style.removeProperty("--hud-arrival");document.getElementById("app")!.inert=false;}
}
