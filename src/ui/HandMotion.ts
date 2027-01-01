import type { DrawPile } from "../game/types";
import { CARD_BACK_URL } from "../scene/textures";
import { readPreferences } from "../preferences";
import { projectiveMatrix, type Point, type Quad } from "./projective";

export interface ScreenPoint { x: number; y: number; width?: number; height?: number; quad?: Quad; lane?:number }
const EASE = "cubic-bezier(.2,.72,.22,1)";
const midpoint = (q: Quad): Point => ({ x: q.reduce((n,p)=>n+p.x,0)/4, y: q.reduce((n,p)=>n+p.y,0)/4 });
const rectangle = (cx:number,cy:number,w:number,h:number,angle=0): Quad => {
  const c=Math.cos(angle),s=Math.sin(angle);
  return [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([x,y])=>({x:cx+x*c-y*s,y:cy+x*s+y*c})) as Quad;
};
const pose = (width:number,height:number,quad:Quad): string => `matrix3d(${projectiveMatrix(width,height,quad).join(",")})`;
const corners = (card:HTMLElement): Quad => {
  const marks=card.querySelector<HTMLElement>(".card-registration");
  if(marks) return [...marks.children].map(n=>{const r=n.getBoundingClientRect();return{x:r.left,y:r.top};}) as Quad;
  const r=card.getBoundingClientRect();return rectangle(r.left+r.width/2,r.top+r.height/2,r.width,r.height);
};

/** Temporary, inert pieces of printed stock bridge the actual projected deck,
 * the single bottom-centred hand, and the actual projected destination lane.
 * A separate inner stock flips while its outer four corners follow the flight. */
export class HandMotion {
  private layer = document.createElement("div");
  private animations = new Set<Animation>();
  private pending = new Set<Promise<void>>();
  private hidden = new Set<HTMLElement>();
  private abort = new AbortController();

  constructor(private onVisibility: (card: HTMLElement, visible: boolean) => void = () => {},private physical?:{deal(uid:number,pile:DrawPile,index:number):Promise<void>;play(uid:number,lane:number):Promise<void>;clear():void}) {
    this.layer.id="cardFlights";this.layer.setAttribute("aria-hidden","true");this.layer.inert=true;document.body.appendChild(this.layer);
    const signal=this.abort.signal;
    window.addEventListener("resize",()=>this.clear(),{signal});
    window.addEventListener("lacurada:preferences",()=>{if(this.reduced)this.clear();},{signal});
    document.addEventListener("visibilitychange",()=>{if(document.hidden)this.clear();},{signal});
  }
  private get reduced():boolean { return readPreferences().reducedMotion; }
  private animate(node:HTMLElement,frames:Keyframe[],duration:number,delay=0,easing=EASE):Promise<void> {
    if(this.reduced || !node.isConnected || typeof node.animate!=="function")return Promise.resolve();
    const animation=node.animate(frames,{duration:duration/readPreferences().cardSpeed,delay:delay/readPreferences().cardSpeed,easing,fill:"both"});this.animations.add(animation);
    const promise=animation.finished.catch(()=>{}).then(()=>{this.animations.delete(animation);this.pending.delete(promise);animation.cancel();});
    this.pending.add(promise);return promise;
  }
  private conceal(card:HTMLElement):void {card.style.visibility="hidden";this.hidden.add(card);this.onVisibility(card,false);}
  private reveal(card:HTMLElement):void {if(this.hidden.delete(card)){card.style.removeProperty("visibility");this.onVisibility(card,true);}}
  private ghost(card:HTMLElement,kind:string):{node:HTMLElement;width:number;height:number;quad:Quad} {
    const quad=corners(card),width=card.clientWidth,height=card.clientHeight,node=document.createElement("div");
    node.className=`${card.className} card-flight flight-${kind}${card.closest(".hand")?" from-hand":""}`;node.style.cssText=card.style.cssText;
    Object.assign(node.style,{left:"0",top:"0",width:`${width}px`,height:`${height}px`,clipPath:"none",transformOrigin:"0 0",transform:pose(width,height,quad)});
    node.dataset.motion=kind;node.dataset.cardId=card.dataset.cardId;
    node.innerHTML=`<span class="flight-stock">${card.innerHTML}<span class="card-flight-back"></span></span>`;
    node.querySelector<HTMLElement>(".card-flight-back")!.style.backgroundImage=`url("${CARD_BACK_URL}")`;
    this.layer.appendChild(node);return {node,width,height,quad};
  }
  /** Only genuinely new UIDs deal. A stat sync never starts the flight again. */
  deal(card:HTMLElement,source:ScreenPoint,index:number,pile:DrawPile="main"):void {
    if(this.physical && card.dataset.uid){if(this.reduced)return;this.conceal(card);const task=this.physical.deal(Number(card.dataset.uid),pile,index).finally(()=>{this.reveal(card);this.pending.delete(task);});this.pending.add(task);return;}
    const rect=card.getBoundingClientRect();if(this.reduced || rect.right<=0 || rect.left>=innerWidth || !rect.width)return;
    const {node,width,height,quad:target}=this.ghost(card,"deal"),sourceQuad=source.quad ?? rectangle(source.x,source.y,source.width??30,source.height??45);
    const from=midpoint(sourceQuad),to=midpoint(target),mid=rectangle(from.x*.34+to.x*.66,from.y*.42+to.y*.58-62,width*.96,height*.96,.055);
    node.dataset.originX=String(source.x);node.dataset.originY=String(source.y);node.dataset.sourceQuad=JSON.stringify(sourceQuad);
    this.conceal(card);
    const duration=660,delay=index*115;
    const flight=this.animate(node,[
      {transform:pose(width,height,sourceQuad),opacity:1},
      {transform:pose(width,height,mid),opacity:1,offset:.52},
      {transform:pose(width,height,target),opacity:1},
    ],duration,delay);
    const flip=this.animate(node.querySelector<HTMLElement>(".flight-stock")!,[
      {transform:"rotateY(180deg)"},{transform:"rotateY(104deg)",offset:.38},{transform:"rotateY(0deg)"},
    ],duration,delay,"cubic-bezier(.32,.12,.18,1)");
    void Promise.all([flight,flip]).then(()=>{this.reveal(card);node.remove();});
  }
  async play(card:HTMLElement,destination:ScreenPoint):Promise<void> {
    if(this.reduced)return;
    if(this.physical && card.dataset.uid){this.conceal(card);try{await this.physical.play(Number(card.dataset.uid),destination.lane??0);}finally{this.reveal(card);}return;}
    const {node,width,height,quad}=this.ghost(card,"summon"),from=midpoint(quad);
    const target=destination.quad ?? rectangle(destination.x,destination.y,destination.width??width*.65,destination.height??height*.65);
    const to=midpoint(target),mid=rectangle(from.x*.37+to.x*.63,from.y*.43+to.y*.57-64,width*.94,height*.94,-.04);
    node.dataset.sourceQuad=JSON.stringify(quad);node.dataset.targetQuad=JSON.stringify(target);this.conceal(card);
    const rebound=target.map(p=>({x:p.x,y:p.y-3.5})) as Quad;
    await this.animate(node,[
      {transform:pose(width,height,quad),opacity:1},
      {transform:pose(width,height,mid),opacity:1,offset:.45},
      {transform:pose(width,height,target),opacity:1,offset:.80},
      {transform:pose(width,height,rebound),opacity:1,offset:.91},
      {transform:pose(width,height,target),opacity:1},
    ],510,0,"cubic-bezier(.25,.58,.35,1)");
    this.contact(to,Math.max(22,Math.hypot(target[1].x-target[0].x,target[1].y-target[0].y)));
    this.reveal(card);node.remove();
  }
  async sacrifice(card:HTMLElement):Promise<void> {
    if(this.reduced)return;
    const {node,quad}=this.ghost(card,"sacrifice");node.classList.add("burning");this.conceal(card);this.cinders(midpoint(quad));this.ink(midpoint(quad));
    await this.animate(node,[
      {opacity:1,filter:"brightness(1)",clipPath:"inset(0 0 0 0)"},
      {opacity:1,filter:"sepia(.6) saturate(2) brightness(1.35)",clipPath:"inset(0 0 0 0)",offset:.16},
      {opacity:.75,filter:"sepia(.8) brightness(.6)",clipPath:"inset(0 0 46% 0)",offset:.50},
      {opacity:0,filter:"brightness(.2)",clipPath:"inset(0 0 100% 0)"},
    ],350,0,"cubic-bezier(.15,.8,.3,1)");
    this.reveal(card);node.remove();
  }
  /** Many Lives gives blood without burning or hiding a surviving creature. */
  async offer(card:HTMLElement):Promise<void> {
    const leaf=card.querySelector<HTMLElement>(".card-leaf")??card;
    await this.animate(leaf,[
      {filter:"brightness(1)",boxShadow:"inset 0 0 0 transparent"},
      {filter:"brightness(1.35) sepia(.25)",boxShadow:"inset 0 0 28px #a62e34b0",offset:.45},
      {filter:"brightness(1)",boxShadow:"inset 0 0 0 transparent"},
    ],280);
  }
  async strike(card:HTMLElement,target:ScreenPoint):Promise<void> {
    if(this.reduced)return;
    const r=card.getBoundingClientRect(),leaf=card.querySelector<HTMLElement>(".card-leaf")??card;
    const dx=(target.x-r.left-r.width/2)*.16,dy=(target.y-r.top-r.height/2)*.20;
    await this.animate(leaf,[{transform:"translate(0,0)"},{transform:`translate(${dx}px,${dy}px) scale(1.06)`,offset:.48},{transform:"translate(0,0)"}],230);
  }
  async move(card:HTMLElement,destination:ScreenPoint):Promise<void> {
    if(this.reduced)return;
    const {node,width,height,quad}=this.ghost(card,"move"),target=destination.quad??rectangle(destination.x,destination.y,destination.width??width,destination.height??height);
    this.conceal(card);await this.animate(node,[{transform:pose(width,height,quad),opacity:1},{transform:pose(width,height,target),opacity:1}],240);this.reveal(card);node.remove();
  }
  private contact(point:Point,width:number):void {
    const shadow=document.createElement("i");shadow.className="card-contact";shadow.style.cssText=`left:${point.x}px;top:${point.y}px;width:${width*.8}px`;this.layer.appendChild(shadow);
    void this.animate(shadow,[{opacity:.5,transform:"translate(-50%,-50%) scale(.7)"},{opacity:0,transform:"translate(-50%,-50%) scale(1.15)"}],170).then(()=>shadow.remove());
  }
  private ink(point:Point):void {
    const slash=document.createElement("i");slash.className="card-ink-cut";slash.style.left=`${point.x}px`;slash.style.top=`${point.y}px`;this.layer.appendChild(slash);
    void this.animate(slash,[{opacity:0,transform:"translate(-50%,-50%) rotate(-24deg) scaleX(.05)"},{opacity:.9,transform:"translate(-50%,-50%) rotate(-24deg) scaleX(1)",offset:.25},{opacity:0,transform:"translate(-50%,-50%) rotate(-24deg) scaleX(1.1)"}],220).then(()=>slash.remove());
    for(let i=0;i<11;i++){
      const drop=document.createElement("i");drop.className="card-inkdrop";drop.style.cssText=`left:${point.x}px;top:${point.y}px;width:${3+i%3}px;height:${4+i%4}px`;this.layer.appendChild(drop);
      void this.animate(drop,[{opacity:0,transform:"translate(0,0) scale(.4)"},{opacity:.9,offset:.13},{opacity:0,transform:`translate(${Math.sin(i*2.4)*(24+i*3)}px,${Math.cos(i*2.4)*(22+i*2)+25}px) scale(.7)`}],330+i%3*40).then(()=>drop.remove());
    }
  }
  private cinders(point:Point):void {
    if(this.reduced)return;
    for(let i=0;i<14;i++){
      const speck=document.createElement("i");speck.className="card-cinder hot";speck.style.left=`${point.x+(i%5-2)*16}px`;speck.style.top=`${point.y+46}px`;this.layer.appendChild(speck);
      void this.animate(speck,[{transform:"translate(0,0) rotate(0)",opacity:0},{opacity:.85,offset:.12},{transform:`translate(${Math.sin(i*7)*40}px,${-68-i%4*25}px) rotate(${i*31}deg)`,opacity:0}],460+(i%3)*80,i*12).then(()=>speck.remove());
    }
  }
  async settled():Promise<void> {await Promise.all([...this.pending]);}
  clear():void {
    this.physical?.clear();
    for(const animation of this.animations)animation.cancel();this.animations.clear();
    for(const card of this.hidden){card.style.removeProperty("visibility");this.onVisibility(card,true);}this.hidden.clear();this.layer.replaceChildren();
  }
  dispose():void {this.clear();this.abort.abort();this.layer.remove();}
}
