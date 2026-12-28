import { CARD_BACK_URL } from "../scene/textures";
import { readPreferences } from "../preferences";
import { projectiveMatrix, type Point, type Quad } from "./projective";

export interface ScreenPoint { x: number; y: number; width?: number; height?: number; quad?: Quad }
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

  constructor() {
    this.layer.id="cardFlights";this.layer.setAttribute("aria-hidden","true");this.layer.inert=true;document.body.appendChild(this.layer);
    const signal=this.abort.signal;
    window.addEventListener("resize",()=>this.clear(),{signal});
    window.addEventListener("lacurada:preferences",()=>{if(this.reduced)this.clear();},{signal});
    document.addEventListener("visibilitychange",()=>{if(document.hidden)this.clear();},{signal});
  }
  private get reduced():boolean { return readPreferences().reducedMotion; }
  private animate(node:HTMLElement,frames:Keyframe[],duration:number,delay=0,easing=EASE):Promise<void> {
    if(this.reduced || !node.isConnected || typeof node.animate!=="function")return Promise.resolve();
    const animation=node.animate(frames,{duration,delay,easing,fill:"both"});this.animations.add(animation);
    const promise=animation.finished.catch(()=>{}).then(()=>{this.animations.delete(animation);this.pending.delete(promise);animation.cancel();});
    this.pending.add(promise);return promise;
  }
  private conceal(card:HTMLElement):void {card.style.visibility="hidden";this.hidden.add(card);}
  private reveal(card:HTMLElement):void {if(this.hidden.delete(card))card.style.removeProperty("visibility");}
  private ghost(card:HTMLElement,kind:string):{node:HTMLElement;width:number;height:number;quad:Quad} {
    const quad=corners(card),width=card.clientWidth,height=card.clientHeight,node=document.createElement("div");
    node.className=`${card.className} card-flight flight-${kind}`;node.style.cssText=card.style.cssText;
    Object.assign(node.style,{left:"0",top:"0",width:`${width}px`,height:`${height}px`,transformOrigin:"0 0",transform:pose(width,height,quad)});
    node.dataset.motion=kind;node.dataset.cardId=card.dataset.cardId;
    node.innerHTML=`<span class="flight-stock">${card.innerHTML}<span class="card-flight-back"></span></span>`;
    node.querySelector<HTMLElement>(".card-flight-back")!.style.backgroundImage=`url("${CARD_BACK_URL}")`;
    this.layer.appendChild(node);return {node,width,height,quad};
  }
  /** Only genuinely new UIDs deal. A stat sync never starts the flight again. */
  deal(card:HTMLElement,source:ScreenPoint,index:number):void {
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
  reflow(before:Map<HTMLElement,DOMRect>):void {
    if(this.reduced)return;
    for(const[card,old]of before){
      if(!card.isConnected || this.hidden.has(card))continue;
      const r=card.getBoundingClientRect(),dx=old.left-r.left,dy=old.top-r.top;
      if(Math.abs(dx)+Math.abs(dy)>1)void this.animate(card,[{transform:`translate(${dx}px,${dy}px)`},{transform:"translate(0,0)"}],270);
    }
  }
  async play(card:HTMLElement,destination:ScreenPoint):Promise<void> {
    if(this.reduced)return;
    const {node,width,height,quad}=this.ghost(card,"summon"),from=midpoint(quad);
    const target=destination.quad ?? rectangle(destination.x,destination.y,destination.width??width*.65,destination.height??height*.65);
    const to=midpoint(target),mid=rectangle(from.x*.37+to.x*.63,from.y*.43+to.y*.57-64,width*.94,height*.94,-.04);
    node.dataset.sourceQuad=JSON.stringify(quad);node.dataset.targetQuad=JSON.stringify(target);this.conceal(card);
    await this.animate(node,[{transform:pose(width,height,quad),opacity:1},{transform:pose(width,height,mid),opacity:1,offset:.53},{transform:pose(width,height,target),opacity:1}],430);
    this.reveal(card);node.remove();
  }
  async sacrifice(card:HTMLElement):Promise<void> {
    if(this.reduced)return;
    const {node,quad}=this.ghost(card,"sacrifice");node.classList.add("burning");this.conceal(card);this.cinders(midpoint(quad));
    await this.animate(node,[
      {opacity:1,filter:"brightness(1.2)",clipPath:"inset(0 0 0 0)"},
      {opacity:.85,filter:"sepia(.8) brightness(.6)",clipPath:"inset(0 0 50% 0)",offset:.5},
      {opacity:0,filter:"brightness(.2)",clipPath:"inset(0 0 100% 0)"},
    ],330,0,"linear");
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
  private cinders(point:Point):void {
    if(this.reduced)return;
    for(let i=0;i<14;i++){
      const speck=document.createElement("i");speck.className="card-cinder hot";speck.style.left=`${point.x+(i%5-2)*16}px`;speck.style.top=`${point.y+46}px`;this.layer.appendChild(speck);
      void this.animate(speck,[{transform:"translate(0,0) rotate(0)",opacity:0},{opacity:.85,offset:.12},{transform:`translate(${Math.sin(i*7)*40}px,${-68-i%4*25}px) rotate(${i*31}deg)`,opacity:0}],460+(i%3)*80,i*12).then(()=>speck.remove());
    }
  }
  async settled():Promise<void> {await Promise.all([...this.pending]);}
  clear():void {
    for(const animation of this.animations)animation.cancel();this.animations.clear();
    for(const card of this.hidden)card.style.removeProperty("visibility");this.hidden.clear();this.layer.replaceChildren();
  }
  dispose():void {this.clear();this.abort.abort();this.layer.remove();}
}
