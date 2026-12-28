import { CARD_BACK_URL } from "../scene/textures";

/** A reversible, keyboard/touch-operable piece of card stock. The shared GPU
 * finish follows its projected four corners, including complete back turns. */
export class CardInspector {
  private abort=new AbortController();
  private rx=-7;
  private ry=-14;
  private zoom=1;
  private drag: {x:number;y:number;rx:number;ry:number;id:number} | null=null;
  private object: HTMLElement;
  constructor(private root: HTMLElement) {
    this.object=root.querySelector<HTMLElement>(".card-object")!;
    root.querySelector<HTMLElement>(".card-reverse")!.style.backgroundImage=`url('${CARD_BACK_URL}')`;
    const stage=root.querySelector<HTMLElement>(".card-turntable")!, signal=this.abort.signal;
    stage.addEventListener("pointerdown",e=>{if(e.button!==0)return;this.drag={x:e.clientX,y:e.clientY,rx:this.rx,ry:this.ry,id:e.pointerId};stage.setPointerCapture(e.pointerId);stage.classList.add("dragging");},{signal});
    stage.addEventListener("pointermove",e=>{if(!this.drag || e.pointerId!==this.drag.id)return;this.rx=Math.max(-65,Math.min(65,this.drag.rx-(e.clientY-this.drag.y)*.33));this.ry=this.drag.ry+(e.clientX-this.drag.x)*.48;this.update();},{signal});
    const release=()=>{this.drag=null;stage.classList.remove("dragging");};
    stage.addEventListener("pointerup",release,{signal}); stage.addEventListener("pointercancel",release,{signal});stage.addEventListener("lostpointercapture",release,{signal});
    stage.addEventListener("keydown",e=>{
      if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","+","=","-"].includes(e.key)) return;
      e.preventDefault();
      if(e.key==="Home"){this.rx=-7;this.ry=-14;this.zoom=1;}
      else if(e.key==="ArrowLeft")this.ry-=12;else if(e.key==="ArrowRight")this.ry+=12;
      else if(e.key==="ArrowUp")this.rx=Math.max(-65,this.rx-8);else if(e.key==="ArrowDown")this.rx=Math.min(65,this.rx+8);
      else this.zoom=Math.max(.8,Math.min(1.5,this.zoom+(e.key==="-"?-.1:.1)));
      this.update();
    },{signal});
    root.querySelectorAll<HTMLButtonElement>("[data-card-view]").forEach(b=>b.addEventListener("click",()=>{
      const action=b.dataset.cardView;
      if(action==="art"){const on=this.object.classList.toggle("art-only");b.setAttribute("aria-pressed",String(on));b.textContent=on?"С ПЕЧАТЬЮ":"ГРАВЮРА";b.setAttribute("aria-label",on?"Вернуть подписи и фольгу":"Показать исходную иллюстрацию без подписей и фольги");}
      else if(action==="reset"){this.rx=-7;this.ry=-14;this.zoom=1;}
      else if(action==="back"){this.rx=0;this.ry=180;}
      else if(action==="front"){this.rx=0;this.ry=0;}
      else this.zoom=Math.max(.8,Math.min(1.5,this.zoom+(action==="in"?.1:-.1)));
      this.update();
    },{signal}));
    this.update();
  }
  private update(): void {
    this.object.style.transform=`rotateX(${this.rx}deg) rotateY(${this.ry}deg) scale(${this.zoom})`;
    this.object.dataset.rx=String(this.rx);this.object.dataset.ry=String(this.ry);
    this.root.querySelector(".card-zoom-value")!.textContent=`${Math.round(this.zoom*100)}%`;
  }
  dispose(): void { this.abort.abort();this.drag=null; }
}
