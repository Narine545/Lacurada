import {readPreferences} from "../preferences";
import {readTextStyle,TEXT_STYLE_EVENT,type TextStyle} from "./textStyle";

/** Punctuation gives a sentence time to breathe. The complete accessible
 * sentence exists immediately; no animation ever locks an answer. */
export function speechRhythm(text:string):number[] {
  let time=0;
  return Array.from(text).map((letter,i)=>{
    const delay=time;time+=/\s/u.test(letter)?17:13+(i%4)*3;
    if(/[,.!?—:;]/u.test(letter))time+=/[.!?]/u.test(letter)?130:70;
    return Math.min(delay,2800);
  });
}
/** Semantic hooks remain available without imposing extra neon/rainbow ink
 * over the chosen two-colour palette. */
export function speechTone(word:string):"blood"|"warm"|"cool"|null {
  const text=word.toLocaleLowerCase("ru");
  if(/кров|жертв/u.test(text))return "blood";
  if(/бесплат|угол|подар|ча[йяюем]/u.test(text))return "warm";
  if(/кост|свеч|тво|пять|побед/u.test(text))return "cool";
  return null;
}

/** Quiet letter entrances, no typing sounds, constant bobbing or answer
 * timers. Motion can be compared live without changing a story/combat state. */
export class ConversationMotion {
  private animations:Animation[]=[];
  private abort=new AbortController();
  private disposed=false;
  private answering=false;
  private reduced=false;
  private mode:TextStyle["motion"]="calm";
  private revision=0;
  private texts:{node:HTMLElement;text:string;answer:boolean}[];
  private media=window.matchMedia("(prefers-reduced-motion: reduce)");
  constructor(private root:HTMLElement){
    const selector="[data-motion-text],[data-motion-reply]";
    this.texts=[...(root.matches(selector)?[root]:[]),...root.querySelectorAll<HTMLElement>(selector)].map(node=>({node,text:node.querySelector(".sr-only")?.textContent??node.textContent??"",answer:node.hasAttribute("data-motion-reply")}));
    const reduce=()=>{if(readPreferences().reducedMotion || this.media.matches){this.reduced=true;this.finish();}};
    window.addEventListener("lacurada:preferences",reduce,{signal:this.abort.signal});
    this.media.addEventListener("change",reduce,{signal:this.abort.signal});
    window.addEventListener(TEXT_STYLE_EVENT,()=>{if(!this.answering && this.mode!==readTextStyle().motion)this.reveal();},{signal:this.abort.signal});
    root.querySelector("[data-finish-reveal]")?.addEventListener("click",()=>this.finish(),{signal:this.abort.signal});
    root.querySelector(".conversation-copy")?.addEventListener("click",()=>this.finish(),{signal:this.abort.signal});
    root.addEventListener("keydown",event=>{
      if((event.key===" " || event.key==="Enter") && !(event.target as HTMLElement).closest("button,input,select,a")){event.preventDefault();this.finish();}
    },{signal:this.abort.signal});
    this.reveal();
  }
  private reveal():void {
    const revision=++this.revision;for(const animation of this.animations)animation.cancel();this.animations=[];
    this.mode=readTextStyle().motion;const expressive=this.mode==="expressive";
    this.reduced=this.mode==="off" || readPreferences().reducedMotion || this.media.matches || typeof this.root.animate!=="function";
    this.root.dataset.reveal=this.reduced?"complete":"playing";delete this.root.dataset.responding;
    for(const{node,text,answer}of this.texts){
      const spoken=document.createElement("span"),flow=document.createElement("span"),delays=speechRhythm(text);
      spoken.className="sr-only";spoken.textContent=text;flow.className="type-flow";flow.setAttribute("aria-hidden","true");
      let cursor=0;
      for(const[w,word]of(text.match(/\S+\s*/gu)??[]).entries()){
        const ink=document.createElement("span");ink.className="type-word";
        const tone=answer?null:speechTone(word);if(tone)ink.classList.add("type-accent",`type-${tone}`);
        if(this.reduced || answer)ink.textContent=word.trimEnd();
        else for(const[i,letter]of Array.from(word.trimEnd()).entries()){
          const glyph=document.createElement("span");glyph.className="type-glyph";glyph.textContent=letter;glyph.style.setProperty("--glyph",String(i));ink.appendChild(glyph);
          const sign=(cursor+i)%2?1:-1,delay=answer?Math.min(120+cursor*3+w*10,640):delays[cursor]??0;
          this.animations.push(glyph.animate([
            {opacity:0,transform:`translate(${sign*(expressive?3+w%3:1)}px,${expressive?9+i%4*3:4+i%2}px) rotate(${sign*(expressive?7:1.5)}deg) scale(.98)`},
            {opacity:1,transform:`translate(0,${expressive?-1.5:0}px) rotate(0) scale(1)`,offset:.8},
            {opacity:1,transform:"translate(0,0) rotate(0) scale(1)"},
          ],{duration:(expressive?600:380)+(i%3)*35,delay,easing:"cubic-bezier(.18,.65,.24,1)",fill:"backwards"}));cursor++;
        }
        flow.appendChild(ink);const spaces=word.match(/\s+$/u)?.[0]??"";
        if(spaces){flow.appendChild(document.createTextNode(spaces));cursor+=spaces.length;}
      }
      node.replaceChildren(spoken,flow);
    }
    if(this.reduced)return;
    this.root.querySelectorAll<HTMLElement>(".conversation-response").forEach((node,i)=>{
      this.animations.push(node.animate([{opacity:.25,transform:"translate(14px,0)"},{opacity:1,transform:"translate(0,0)"}],{duration:300,delay:70+i*55,easing:"cubic-bezier(.16,1,.3,1)",fill:"backwards"}));
    });
    void Promise.all(this.animations.map(a=>a.finished.catch(()=>{}))).then(()=>{if(!this.disposed && revision===this.revision)this.root.dataset.reveal="complete";});
  }
  respond(button:HTMLElement,action:()=>void):void {
    if(this.answering || this.disposed)return;this.answering=true;this.finish();
    if(this.reduced){action();return;}
    this.root.dataset.responding="true";button.dataset.chosen="true";
    const press=button.animate([{opacity:1,transform:"translateX(0)"},{opacity:1,transform:"translateX(6px)"}],{duration:135,easing:"ease-out"});this.animations.push(press);
    this.root.querySelectorAll<HTMLElement>(".type-word").forEach((word,i)=>this.animations.push(word.animate([
      {opacity:1,transform:"translateY(0)"},{opacity:0,transform:`translate(${i%2?2:-2}px,-5px)`},
    ],{duration:140,delay:i%4*9,fill:"forwards",easing:"ease-in"})));
    void press.finished.catch(()=>{}).then(()=>{if(!this.disposed)action();});
  }
  finish():void {for(const animation of this.animations)if(animation.playState!=="idle")animation.finish();this.root.dataset.reveal="complete";}
  dispose():void {this.disposed=true;this.revision++;this.abort.abort();for(const animation of this.animations)animation.cancel();this.animations=[];}
}

export function conversationBody(speech:string,choices:string,meta:string,chapter:string):string {
  return `<div class="conversation-layout"><div class="conversation-copy"><blockquote class="visit-speech" data-motion-text>${speech}</blockquote><button class="reveal-skip" data-finish-reveal aria-label="Показать всю реплику сразу">···</button></div><div class="conversation-choices" aria-label="Твой ответ"><div class="visit-responses">${choices}</div></div><div class="sr-only">${chapter}. ${meta}</div></div>`;
}
export function conversationResponse(id:string,label:string,_index:number,primary=false,extra=""):string {
  return `<button aria-label="${label}" ${id?`id="${id}"`:""} ${extra} ${primary?"autofocus":""} class="conversation-response ${primary?"response-primary":""}"><span class="response-label" data-motion-reply>${label}</span></button>`;
}
