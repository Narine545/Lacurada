import { readPreferences } from "../preferences";

/** Quiet, irregular spoken rhythm; punctuation gives the sentence room to
 * breathe. Animation never changes the complete accessible sentence. */
export function speechRhythm(text:string):number[] {
  let time=0;
  return Array.from(text).map((letter,i)=>{
    const delay=time;time+=/\s/u.test(letter)?17:13+(i%4)*3;
    if(/[,.!?—:;]/u.test(letter))time+=/[.!?]/u.test(letter)?130:70;
    return Math.min(delay,2800);
  });
}

/** Semantic ink, not random rainbow lettering. The same warm/cold hierarchy
 * remains when animations are disabled or skipped. */
export function speechTone(word:string):"blood"|"warm"|"cool"|null {
  const text=word.toLocaleLowerCase("ru");
  if(/кров|жертв/u.test(text))return "blood";
  if(/бесплат|угол|подар|ча[йяюем]/u.test(text))return "warm";
  if(/кост|свеч|тво|пять|побед/u.test(text))return "cool";
  return null;
}

/** Letters gather in the air, rather than a typeset panel sliding into view.
 * No typewriter audio, timers that lock answers, or endlessly bobbing text. */
export class ConversationMotion {
  private animations: Animation[] = [];
  private abort = new AbortController();
  private disposed = false;
  private answering = false;
  private reduced = false;
  constructor(private root: HTMLElement) {
    root.dataset.reveal="complete";delete root.dataset.responding;
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced=readPreferences().reducedMotion || media.matches || typeof root.animate!=="function";
    if(!this.reduced)root.dataset.reveal="playing";
    const reduce=()=>{if(readPreferences().reducedMotion || media.matches){this.reduced=true;this.finish();}};
    window.addEventListener("lacurada:preferences",reduce,{signal:this.abort.signal});
    media.addEventListener("change",reduce,{signal:this.abort.signal});
    root.querySelectorAll<HTMLElement>("[data-motion-text]").forEach(node=>{
      const text=node.textContent??"",spoken=document.createElement("span"),flow=document.createElement("span"),delays=speechRhythm(text);
      spoken.className="sr-only";spoken.textContent=text;flow.className="type-flow";flow.setAttribute("aria-hidden","true");
      let cursor=0;
      for(const [w,word] of (text.match(/\S+\s*/gu)??[]).entries()){
        const ink=document.createElement("span");ink.className="type-word";
        const tone=speechTone(word);if(tone)ink.classList.add("type-accent",`type-${tone}`);
        if(this.reduced)ink.textContent=word.trimEnd();
        else for(const [i,letter]of Array.from(word.trimEnd()).entries()){
          const glyph=document.createElement("span");glyph.className="type-glyph";glyph.textContent=letter;ink.appendChild(glyph);
          const sign=(cursor+i)%2?1:-1,delay=delays[cursor]??0;
          this.animations.push(glyph.animate([
            {opacity:0,transform:`translate(${sign*(3+w%3)}px,${9+i%4*3}px) rotate(${sign*7}deg) scale(.94)`},
            {opacity:1,transform:`translate(${sign*.5}px,-1.5px) rotate(${sign*.7}deg) scale(1.01)`,offset:.72},
            {opacity:1,transform:"translate(0,0) rotate(0) scale(1)"},
          ],{duration:640+(i%3)*55,delay,easing:"cubic-bezier(.18,.65,.24,1)",fill:"backwards"}));
          cursor++;
        }
        flow.appendChild(ink);
        const spaces=word.match(/\s+$/u)?.[0]??"";if(spaces){flow.appendChild(document.createTextNode(spaces));cursor+=spaces.length;}
      }
      node.replaceChildren(spoken,flow);
    });
    if(this.reduced)return;
    root.querySelectorAll<HTMLElement>(".conversation-response").forEach((node,i)=>{
      this.animations.push(node.animate([{opacity:0,transform:"translate(-7px,5px)"},{opacity:1,transform:"translate(0,0)"}],{duration:460,delay:180+i*75,easing:"cubic-bezier(.16,1,.3,1)",fill:"backwards"}));
    });
    root.querySelector("[data-finish-reveal]")?.addEventListener("click",()=>this.finish(),{signal:this.abort.signal});
    root.querySelector(".conversation-copy")?.addEventListener("click",()=>this.finish(),{signal:this.abort.signal});
    root.addEventListener("keydown",event=>{
      if((event.key===" " || event.key==="Enter") && !(event.target as HTMLElement).closest("button,input,select,a")){event.preventDefault();this.finish();}
    },{signal:this.abort.signal});
    void Promise.all(this.animations.map(a=>a.finished.catch(()=>{}))).then(()=>{if(!this.disposed)root.dataset.reveal="complete";});
  }
  respond(button:HTMLElement,action:()=>void):void {
    if(this.answering || this.disposed)return;this.answering=true;this.finish();
    if(this.reduced){action();return;}
    this.root.dataset.responding="true";button.dataset.chosen="true";
    const press=button.animate([{opacity:1,transform:"translateX(0)"},{opacity:1,transform:"translateX(8px)"}],{duration:135,easing:"ease-out"});
    this.animations.push(press);
    this.root.querySelectorAll<HTMLElement>(".type-word").forEach((word,i)=>this.animations.push(word.animate([
      {opacity:1,transform:"translateY(0)"},{opacity:0,transform:`translate(${i%2?2:-2}px,-6px)`},
    ],{duration:140,delay:i%4*9,fill:"forwards",easing:"ease-in"})));
    void press.finished.catch(()=>{}).then(()=>{if(!this.disposed)action();});
  }
  finish():void {for(const a of this.animations)if(a.playState!=="idle")a.finish();this.root.dataset.reveal="complete";}
  dispose():void {this.disposed=true;this.abort.abort();for(const a of this.animations)a.cancel();this.animations=[];}
}

export function conversationBody(speech:string,choices:string,meta:string,chapter:string):string {
  return `<div class="conversation-layout"><div class="conversation-copy"><blockquote class="visit-speech" data-motion-text>${speech}</blockquote><button class="reveal-skip" data-finish-reveal aria-label="Показать всю реплику сразу">···</button></div><div class="conversation-choices" aria-label="Твой ответ"><div class="visit-responses">${choices}</div></div><div class="sr-only">${chapter}. ${meta}</div></div>`;
}
export function conversationResponse(id:string,label:string,_index:number,primary=false,extra=""):string {
  return `<button aria-label="${label}" ${id?`id="${id}"`:""} ${extra} ${primary?"autofocus":""} class="conversation-response ${primary?"response-primary":""}"><span class="response-label">${label}</span></button>`;
}
