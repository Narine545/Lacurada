import type { Scene } from "@babylonjs/core/scene";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { cardDef } from "../game/cards";
import { SIGILS } from "../game/sigils";
import { icon, type IconName } from "../ui/icons";
import { artFormat } from "../ui/cardAppearance";
import { cardArtURL } from "./textures";

export interface HeldPrint { defId: string; attack: number; health: number; index: number }
const paths = new Map<IconName, Path2D[]>();
function drawIcon(ctx: CanvasRenderingContext2D, name: IconName, x: number, y: number, size: number, color: string): void {
  let shapes=paths.get(name);
  if(!shapes){const svg=new DOMParser().parseFromString(icon(name),"image/svg+xml");shapes=[...svg.querySelectorAll("path")].map(p=>new Path2D(p.getAttribute("d")!));paths.set(name,shapes);}
  ctx.save();ctx.translate(x,y);ctx.scale(size/24,size/24);ctx.strokeStyle=color;ctx.lineWidth=1.25;ctx.lineCap="round";ctx.lineJoin="round";for(const path of shapes)ctx.stroke(path);ctx.restore();
}
function titleLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words=text.split(" "),lines:string[]=[];let line="";
  for(const word of words){const next=line?`${line} ${word}`:word;if(line && ctx.measureText(next).width>maxWidth){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);return lines;
}

export function heldTitle(ctx: CanvasRenderingContext2D, text: string): { lines: string[]; size: number } {
  for(const size of [56,52,48,44,40,36]){
    ctx.font=`500 ${size}px "Cormorant Garamond"`;
    const lines=titleLines(ctx,text,438);
    if(lines.length<=2 && lines.every(line=>ctx.measureText(line).width<=438))return {lines,size};
  }
  return {lines:titleLines(ctx,text,438),size:36};
}

/** A render texture, not a modified asset: opaque source RGB is contained in
 * full, then live rules typography is printed above it. Keeping ink on the 3D
 * face lets neighbouring cards occlude it naturally instead of showing all
 * their DOM labels through each other. The inspector still uses the original. */
export class HeldCardTexture {
  readonly texture: DynamicTexture;
  readonly loaded: Promise<void>;
  private finish: (()=>void) | undefined;
  private disposed=false;
  private painted=false;
  private image=new Image();
  constructor(scene: Scene, private print: HeldPrint, ready: () => void) {
    this.loaded=new Promise(resolve=>{this.finish=resolve;});
    this.texture=new DynamicTexture(`Held print:${print.defId}:${print.index}`,{width:512,height:768},scene,true,Texture.TRILINEAR_SAMPLINGMODE);
    this.texture.anisotropicFilteringLevel=8;
    const paint=()=>{void document.fonts.ready.then(()=>{if(this.disposed)return;this.draw(this.print);this.painted=true;this.finish?.();ready();});};
    this.image.onload=paint;this.image.onerror=paint;
    this.image.src=cardArtURL(cardDef(print.defId));
  }
  /** Reprint current numbers/shortcut on the same opaque stock. Reflow and
   * wounds must not hide the card while another Image/canvas is recreated. */
  update(print:HeldPrint):void {
    if(this.disposed)return;const changedArt=this.print.defId!==print.defId;this.print=print;
    if(changedArt){this.painted=false;this.image.src=cardArtURL(cardDef(print.defId));return;}
    if(this.painted)this.draw(print);
  }
  private draw(print:HeldPrint):void {
    const ctx=this.texture.getContext() as unknown as CanvasRenderingContext2D,def=cardDef(print.defId),w=512,h=768;
    ctx.clearRect(0,0,w,h);ctx.fillStyle="#020403";ctx.fillRect(0,0,w,h);
    const format=artFormat(def),top=format==="landscape"?h*.09:0,areaHeight=format==="landscape"?h*.64:format==="panel"?h*.85:h;
    if(this.image.naturalWidth){
      const scale=Math.min(w/this.image.naturalWidth,areaHeight/this.image.naturalHeight),iw=this.image.naturalWidth*scale,ih=this.image.naturalHeight*scale;
      ctx.drawImage(this.image,(w-iw)/2,top+(areaHeight-ih)/2,iw,ih);
    }
    const bottom=ctx.createLinearGradient(0,h*.48,0,h);bottom.addColorStop(0,"#070b0800");bottom.addColorStop(.6,"#100d0bc9");bottom.addColorStop(1,"#0c0b08fa");ctx.fillStyle=bottom;ctx.fillRect(0,0,w,h);

    ctx.shadowColor="#000";ctx.shadowBlur=8;ctx.shadowOffsetY=2;ctx.fillStyle="#f0e1bf";
    const title=heldTitle(ctx,def.name);ctx.font=`500 ${title.size}px "Cormorant Garamond"`;
    ctx.textBaseline="top";title.lines.forEach((line,i)=>ctx.fillText(line,30,(title.lines.length===1?556:504)+i*54));
    ctx.font='70px "VT323"';ctx.textAlign="right";ctx.fillText(def.cost?String(def.cost):"·",448,18);
    drawIcon(ctx,def.costType==="blood"?"blood":def.costType==="bones"?"bone":"ember",459,24,32,def.costType==="blood"?"#dc9276":"#d3dab1");
    ctx.textAlign="left";ctx.font='46px Georgia';ctx.fillStyle="#cfdaad";
    def.sigils.forEach((id,i)=>ctx.fillText(SIGILS[id].mark,30+i*65,628));
    drawIcon(ctx,"sword",30,701,42,"#c6c5a3");drawIcon(ctx,"heart",446,703,37,"#c58b70");
    ctx.font='86px "VT323"';ctx.fillStyle="#ede0ba";ctx.textBaseline="middle";ctx.fillText(String(print.attack),84,724);ctx.textAlign="right";ctx.fillText(String(print.health),432,724);
    ctx.textAlign="center";ctx.font='34px "VT323"';ctx.fillStyle="#b6c39a";ctx.fillText(print.index>=0 && print.index<9?String(print.index+1):"",256,729);
    this.texture.update(true);
  }
  dispose():void {this.disposed=true;this.finish?.();this.image.onload=null;this.image.onerror=null;this.texture.dispose();}
}
