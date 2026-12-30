import type { Scene } from "@babylonjs/core/scene";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { cardDef } from "../game/cards";
import { SIGILS } from "../game/sigils";
import { icon, type IconName } from "../ui/icons";
import { artFormat } from "../ui/cardAppearance";
import { cardArtURL } from "./textures";
import type { SacrificePrint } from "./sacrificePrint";

export interface HeldPrint { defId: string; attack: number; health: number; index: number; selected?:boolean; sacrifice?:SacrificePrint }
export const PRINT_SIZE = { width: 512, height: 768 } as const;
const paths = new Map<IconName, Path2D[]>();
let fonts: Promise<unknown> | undefined;
/** fonts.ready alone does not load a face first used by a canvas. In
 * particular its Cyrillic subset must be ready BEFORE measuring a long name. */
export function cardPrintFonts(): Promise<unknown> {
  return fonts ??= Promise.all([
    document.fonts.load('600 56px "Cormorant Garamond"', 'Служительница святыни'),
    document.fonts.load('500 72px "IBM Plex Mono"', '0123456789'),
    document.fonts.load('500 30px "IBM Plex Mono"', 'ЖЕРТВА НЕЛЬЗЯ'),
  ]).catch(() => {});
}
function drawIcon(ctx: CanvasRenderingContext2D, name: IconName, x: number, y: number, size: number, color: string): void {
  let shapes = paths.get(name);
  if (!shapes) { const svg = new DOMParser().parseFromString(icon(name), "image/svg+xml"); shapes = [...svg.querySelectorAll("path")].map(p => new Path2D(p.getAttribute("d")!)); paths.set(name, shapes); }
  ctx.save(); ctx.translate(x,y); ctx.scale(size/24,size/24); ctx.strokeStyle=color; ctx.lineWidth=1.25; ctx.lineCap="round"; ctx.lineJoin="round"; for (const path of shapes) ctx.stroke(path); ctx.restore();
}
function titleLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []; let line = "";
  for (const word of text.split(/\s+/u)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line); return lines;
}
export function heldTitle(ctx: CanvasRenderingContext2D, text: string): { lines: string[]; size: number; lineHeight: number; top: number } {
  for (let size = 56; size >= 16; size -= 2) {
    ctx.font = `600 ${size}px "Cormorant Garamond"`;
    const lines = titleLines(ctx,text,438), lineHeight = size * 1.08;
    if (lines.length <= 2 && lines.every(line => ctx.measureText(line).width <= 438)) return { lines, size, lineHeight, top: 612 - lines.length * lineHeight };
  }
  // Authored names all fit above; retain the whole string even for future data.
  const size=16,lines=titleLines(ctx,text,438),lineHeight=size*1.08;
  return {lines,size,lineHeight,top:612-lines.length*lineHeight};
}

/** Tiny engraved side-wall, then a clean cream face. This is live rules ink,
 * never a frame, source-image filter or extra card layer. */
function reliefText(ctx:CanvasRenderingContext2D,text:string,x:number,y:number):void {
  ctx.save();const face=ctx.fillStyle;
  ctx.shadowColor="#02090ee8";ctx.shadowBlur=4;ctx.shadowOffsetY=2;
  ctx.lineWidth=2.4;ctx.lineJoin="round";ctx.strokeStyle="#071a22ed";ctx.strokeText(text,x,y);
  ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.fillStyle="#1a3437";ctx.fillText(text,x+.8,y+1.5);
  ctx.fillStyle=face;ctx.fillText(text,x,y);ctx.restore();
}

/** Full opaque art and rules ink on one stock texture. The logical print is
 * supersampled, never a stretched 512px canvas. Stat updates reuse that stock. */
export class HeldCardTexture {
  readonly texture: DynamicTexture;
  readonly loaded: Promise<void>;
  private finish: (() => void) | undefined;
  private disposed = false;
  private painted = false;
  private image = new Image();
  constructor(scene: Scene, private print: HeldPrint, ready: () => void, private detail: 1 | 2 = 2) {
    this.loaded = new Promise(resolve => { this.finish = resolve; });
    this.texture = new DynamicTexture(`Held print:${print.defId}:${print.index}`, { width: PRINT_SIZE.width*detail, height: PRINT_SIZE.height*detail }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
    this.texture.anisotropicFilteringLevel = 16;
    const paint = () => { void cardPrintFonts().then(() => { if (this.disposed) return; this.draw(this.print); this.painted=true; this.finish?.(); ready(); }); };
    this.image.onload=paint; this.image.onerror=paint; this.image.src=cardArtURL(cardDef(print.defId));
  }
  setDetail(detail: 1 | 2): void {
    if (detail === this.detail || this.disposed) return;
    this.detail=detail; this.texture.scaleTo(PRINT_SIZE.width*detail,PRINT_SIZE.height*detail);
    if (this.painted) this.draw(this.print);
  }
  update(print: HeldPrint): void {
    if (this.disposed) return; const changedArt=this.print.defId!==print.defId; this.print=print;
    if (changedArt) { this.painted=false; this.image.src=cardArtURL(cardDef(print.defId)); return; }
    if (this.painted) this.draw(print);
  }
  private draw(print: HeldPrint): void {
    const ctx=this.texture.getContext() as unknown as CanvasRenderingContext2D,def=cardDef(print.defId),w=PRINT_SIZE.width,h=PRINT_SIZE.height;
    ctx.save(); ctx.setTransform(this.detail,0,0,this.detail,0,0); ctx.clearRect(0,0,w,h); ctx.fillStyle="#020403"; ctx.fillRect(0,0,w,h);
    ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality="high";
    const format=artFormat(def),top=format==="landscape"?h*.09:0,areaHeight=format==="landscape"?h*.64:format==="panel"?h*.85:h;
    if (this.image.naturalWidth) {
      const scale=Math.min(w/this.image.naturalWidth,areaHeight/this.image.naturalHeight),iw=this.image.naturalWidth*scale,ih=this.image.naturalHeight*scale;
      ctx.drawImage(this.image,(w-iw)/2,top+(areaHeight-ih)/2,iw,ih);
    }
    const bottom=ctx.createLinearGradient(0,h*.48,0,h); bottom.addColorStop(0,"#070b0800"); bottom.addColorStop(.6,"#100d0bc9"); bottom.addColorStop(1,"#0c0b08fa"); ctx.fillStyle=bottom; ctx.fillRect(0,0,w,h);
    ctx.shadowColor="#000"; ctx.shadowBlur=5; ctx.shadowOffsetY=1.5; ctx.fillStyle="#fbf0d6"; ctx.textAlign="left"; ctx.textBaseline="top";
    const title=heldTitle(ctx,def.name); title.lines.forEach((line,i)=>reliefText(ctx,line,34,title.top+i*title.lineHeight));
    ctx.font='500 62px "IBM Plex Mono"'; ctx.textAlign="right"; reliefText(ctx,def.cost?String(def.cost):"·",446,20);
    drawIcon(ctx,def.costType==="blood"?"blood":def.costType==="bones"?"bone":"ember",459,25,32,def.costType==="blood"?"#f0a5a6":def.costType==="bones"?"#b2d8dc":"#f6ba89");
    ctx.textAlign="left"; ctx.font='42px Georgia'; ctx.fillStyle="#b6d8d7"; def.sigils.forEach((id,i)=>ctx.fillText(SIGILS[id].mark,34+i*65,635));
    drawIcon(ctx,"sword",30,701,42,"#b7d4d9"); drawIcon(ctx,"heart",446,703,37,"#f1b19c");
    ctx.font='500 72px "IBM Plex Mono"'; ctx.fillStyle="#fbf0d6"; ctx.textBaseline="middle"; reliefText(ctx,String(print.attack),84,723); ctx.textAlign="right"; reliefText(ctx,String(print.health),432,723);
    ctx.textAlign="center"; ctx.font='400 27px "IBM Plex Mono"'; ctx.fillStyle="#a3bfc5"; ctx.fillText(print.index>=0 && print.index<9?String(print.index+1):"",256,729);
    if(print.selected){
      // A small committed-choice mark, never a frame or a hover effect.
      ctx.save();ctx.strokeStyle="#ffc18f";ctx.lineWidth=7;ctx.lineCap="round";ctx.shadowColor="#000";ctx.shadowBlur=8;
      ctx.beginPath();ctx.moveTo(35,43);ctx.lineTo(46,55);ctx.lineTo(69,25);ctx.stroke();ctx.restore();
    }
    if(print.sacrifice){
      const mark=print.sacrifice,cx=w/2,cy=350,ink=mark.state==="marked"?"#ffb5ac":mark.state==="locked"?"#bac6c5":"#b3e0df";
      ctx.save();ctx.shadowBlur=0;
      const shade=ctx.createRadialGradient(cx,cy,20,cx,cy,180);shade.addColorStop(0,"#090807df");shade.addColorStop(.65,"#090807a8");shade.addColorStop(1,"#09080700");ctx.fillStyle=shade;ctx.fillRect(35,cy-180,w-70,360);
      ctx.shadowColor="#000";ctx.shadowBlur=12;ctx.fillStyle=ink;ctx.strokeStyle=ink;ctx.lineWidth=5;ctx.lineCap="round";
      if(mark.state==="locked"){
        drawIcon(ctx,"blood",cx-35,cy-75,70,ink);ctx.beginPath();ctx.moveTo(cx-43,cy-5);ctx.lineTo(cx+42,cy-85);ctx.stroke();
      }else{
        drawIcon(ctx,"blood",cx-70,cy-78,68,ink);ctx.textAlign="left";ctx.textBaseline="middle";ctx.font='500 80px "IBM Plex Mono"';ctx.fillText(String(mark.blood),cx+8,cy-37);
        if(mark.state==="marked"){
          ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(cx-40,cy+20);ctx.lineTo(cx-8,cy+48);ctx.lineTo(cx+50,cy-8);ctx.stroke();
        }
      }
      ctx.textAlign="center";ctx.textBaseline="top";ctx.font='500 28px "IBM Plex Mono"';ctx.fillText(mark.state==="marked"?"ЖЕРТВА":mark.state==="locked"?"НЕЛЬЗЯ":"В ЖЕРТВУ",cx,cy+74);
      if(mark.retained){ctx.font='500 27px "IBM Plex Mono"';ctx.fillText("∞ ОСТАНЕТСЯ",cx,cy+113);}
      ctx.restore();
    }
    ctx.restore(); this.texture.update(true);
  }
  dispose(): void { this.disposed=true; this.finish?.(); this.image.onload=null; this.image.onerror=null; this.texture.dispose(); }
}
