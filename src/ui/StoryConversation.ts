import type {StoryBeat} from "../game/visitStory";
import type {TableProjection} from "../scene/tableLayout";
import {ConversationMotion,conversationBody,conversationResponse} from "./ConversationMotion";
import {conversationTop,storyConversationLayout} from "./storyConversationLayout";
import {fitConversation} from "./ConversationFit";
import {applyTextStyle,readTextStyle,TEXT_STYLE_EVENT} from "./textStyle";

const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
/** Nonmodal, persistent conversation. A generous seated composition, no
 * modal backdrop, scroller, automatic answer or hidden gameplay lock. */
export class StoryConversation {
  readonly element:HTMLElement;
  private motion:ConversationMotion|null=null;
  private current:string|null=null;
  private projection:TableProjection|undefined;
  private layoutKey="";
  private style=readTextStyle();
  private styleRevision=0;
  private abort=new AbortController();
  constructor(private hud:HTMLElement,private choose:(at:string,reply:string)=>boolean){
    applyTextStyle(this.style);
    this.element=document.createElement("section");this.element.className="visit-story";this.element.hidden=true;
    this.element.setAttribute("role","region");this.element.setAttribute("aria-label","Разговор с тётей — можно продолжать играть в карты");
    this.element.addEventListener("keydown",event=>{if(event.key==="Enter" || event.key===" ")event.stopPropagation();},{signal:this.abort.signal});
    this.element.addEventListener("click",event=>{
      const button=(event.target as Element).closest<HTMLButtonElement>("[data-story-reply]");if(!button || button.disabled || !this.current)return;
      // Save synchronously. A menu opened during incoming letters must not
      // undo this answer or allow a stale animation callback to answer again.
      button.disabled=true;const at=this.current,hadFocus=this.element.contains(document.activeElement);
      if(!this.choose(at,button.dataset.storyReply!)){button.disabled=false;return;}
      if(hadFocus && !this.element.hidden)this.element.querySelector<HTMLElement>("button[data-story-reply]")?.focus({preventScroll:true});
    },{signal:this.abort.signal});
    const refresh=()=>{this.style=readTextStyle();this.styleRevision++;this.layoutKey="";this.place();};
    for(const name of["resize",TEXT_STYLE_EVENT,"lacurada:text-lab-layout","lacurada:text-metrics"])window.addEventListener(name,refresh,{signal:this.abort.signal});
    void document.fonts.ready.then(()=>{if(!this.abort.signal.aborted)refresh();});
    hud.appendChild(this.element);
  }
  get active():boolean{return this.current!==null;}
  show(beat:StoryBeat):void {
    if(this.current===beat.id){this.place();return;}
    this.motion?.dispose();this.current=beat.id;this.layoutKey="";
    this.element.dataset.storyNode=beat.id;this.element.dataset.storyPart=String(beat.part+1);
    const choices=beat.replies?.map((r,i)=>conversationResponse("",escape(r.text),i,false,`data-story-reply="${r.id}"`)).join("")
      ??conversationResponse("","Дальше",0,false,'data-story-reply="next" data-story-continue');
    this.element.innerHTML=conversationBody(escape(beat.text),choices,"","Сюжетный разговор");
    this.element.querySelector(".conversation-copy")!.setAttribute("aria-live","polite");
    this.element.hidden=false;this.motion=new ConversationMotion(this.element);this.place();
  }
  focus():void {this.place();this.motion?.finish();if(!this.element.hidden)this.element.querySelector<HTMLElement>("[data-story-reply]")?.focus({preventScroll:true});}
  hide():void {
    this.element.hidden=true;this.motion?.dispose();this.motion=null;this.current=null;this.layoutKey="";this.attention(false,false);
  }
  private attention(visible:boolean,pending:boolean):void {
    document.body.classList.toggle("story-reading",visible);
    this.hud.toggleAttribute("data-story-away",pending && !visible);
    const button=this.hud.querySelector<HTMLButtonElement>("#lookSeated");if(!button || !document.body.classList.contains("visiting"))return;
    const label=pending && !visible?"ПРОДОЛЖИТЬ РАЗГОВОР":"К ТЁТЕ",accessible=pending && !visible?"Вернуться к тёте и продолжить разговор":"Посмотреть на тётю";
    if(button.textContent!==label)button.textContent=label;
    if(button.getAttribute("aria-label")!==accessible)button.setAttribute("aria-label",accessible);
  }
  place(projection?:TableProjection):void {
    if(projection)this.projection=projection;if(!this.current)return;
    const visible=(!this.projection || this.projection.view==="seated") && !document.body.classList.contains("placing");
    this.attention(visible,true);
    if(!visible){this.element.hidden=true;this.motion?.finish();return;}
    this.element.hidden=false;
    const width=innerWidth,height=innerHeight,style=this.style,lab=document.body.classList.contains("text-lab-open");
    const key=`${width}/${height}/${this.current}/${this.styleRevision}/${lab}`;if(key===this.layoutKey)return;
    this.layoutKey=key;
    const spot=storyConversationLayout(width,height,style,lab);
    Object.assign(this.element.style,{left:`${spot.x}px`,width:`${spot.width}px`});
    const measured=fitConversation(this.element,spot.height);
    this.element.style.top=`${conversationTop(spot,height,measured)}px`;
  }
  dispose():void {this.hide();this.abort.abort();this.element.remove();}
}
