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
  ctx.shadowColor="#000";ctx.shadowBlur=8;ctx.shadowOffsetY=3;
  ctx.lineWidth=4.5;ctx.lineJoin="round";ctx.strokeStyle="#02080cf5";ctx.strokeText(text,x,y);
  ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.fillStyle="#1a3437";ctx.fillText(text,x+.8,y+1.5);
  ctx.fillStyle=face;ctx.fillText(text,x,y);ctx.restore();
}

/** A substantial wax/ink offering print, not a faint status caption. The
 * card's name, price, sigils and stats keep their own untouched print zones. */
function drawOffering(ctx:CanvasRenderingContext2D,mark:SacrificePrint):void {
  const x=256,y=300,chosen=mark.state==="marked",locked=mark.state==="locked",ink=locked?"#e0e5e0":"#fff2cf";
  ctx.save();ctx.shadowBlur=0;
  const veil=ctx.createRadialGradient(x,y,36,x,y,225);veil.addColorStop(0,"#02070af5");veil.addColorStop(.65,"#02070acf");veil.addColorStop(1,"#02070a00");ctx.fillStyle=veil;ctx.fillRect(20,75,472,420);
  const drop=()=>{ctx.beginPath();ctx.moveTo(x,y-104);ctx.bezierCurveTo(x-25,y-55,x-79,y-5,x-72,y+42);ctx.bezierCurveTo(x-65,y+113,x+66,y+113,x+73,y+42);ctx.bezierCurveTo(x+80,y-5,x+25,y-55,x,y-104);ctx.closePath();};
  const wax=ctx.createLinearGradient(x-75,y-80,x+75,y+95);wax.addColorStop(0,locked?"#415357":chosen?"#c84745":"#387784");wax.addColorStop(.5,locked?"#152329":chosen?"#6d152a":"#123845");wax.addColorStop(1,"#050e15");
  drop();ctx.shadowColor="#000";ctx.shadowBlur=19;ctx.shadowOffsetY=6;ctx.strokeStyle="#010409";ctx.lineWidth=20;ctx.stroke();ctx.fillStyle=wax;ctx.fill();
  ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.strokeStyle=ink;ctx.lineWidth=5.5;ctx.stroke();
  ctx.beginPath();ctx.moveTo(x-12,y-62);ctx.bezierCurveTo(x-32,y-30,x-60,y+8,x-53,y+40);ctx.strokeStyle=chosen?"#ffb58c":"#b3edf1";ctx.lineWidth=3;ctx.stroke();
  if(locked){
    ctx.beginPath();ctx.moveTo(x-88,y+90);ctx.lineTo(x+87,y-83);ctx.strokeStyle="#02070a";ctx.lineWidth=18;ctx.stroke();ctx.strokeStyle="#e0e5e0";ctx.lineWidth=7;ctx.stroke();
  }else{
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.font='500 90px "IBM Plex Mono"';ctx.lineWidth=11;ctx.strokeStyle="#01060a";ctx.strokeText(String(mark.blood),x,y+26);ctx.fillStyle="#fff5d9";ctx.fillText(String(mark.blood),x,y+26);
    if(chosen){
      ctx.beginPath();ctx.moveTo(x+45,y+63);ctx.lineTo(x+74,y+88);ctx.lineTo(x+128,y+23);ctx.lineCap="round";ctx.lineJoin="round";ctx.lineWidth=20;ctx.strokeStyle="#02070b";ctx.stroke();ctx.lineWidth=9;ctx.strokeStyle="#ffe0a3";ctx.stroke();
    }
  }
  ctx.textAlign="center";ctx.textBaseline="top";ctx.fillStyle=ink;ctx.font=`500 ${chosen?44:38}px "IBM Plex Mono"`;
  ctx.lineWidth=9;ctx.strokeStyle="#000";const label=chosen?"ЖЕРТВА":locked?"НЕЛЬЗЯ":"В ЖЕРТВУ";ctx.strokeText(label,x,y+116);reliefText(ctx,label,x,y+116);
  if(mark.retained){ctx.font='500 27px "IBM Plex Mono"';ctx.fillStyle="#b4f0ec";ctx.strokeText("∞ ОСТАНЕТСЯ",x,y+164);reliefText(ctx,"∞ ОСТАНЕТСЯ",x,y+164);}
  ctx.restore();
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
    ctx.textAlign="left"; ctx.font='50px Georgia'; ctx.fillStyle="#c3e9e8"; def.sigils.forEach((id,i)=>reliefText(ctx,SIGILS[id].mark,34+i*70,635));
    drawIcon(ctx,"sword",30,701,42,"#b7d4d9"); drawIcon(ctx,"heart",446,703,37,"#f1b19c");
    ctx.font='500 72px "IBM Plex Mono"'; ctx.fillStyle="#fbf0d6"; ctx.textBaseline="middle"; reliefText(ctx,String(print.attack),84,723); ctx.textAlign="right"; reliefText(ctx,String(print.health),432,723);
    ctx.textAlign="center"; ctx.font='400 27px "IBM Plex Mono"'; ctx.fillStyle="#a3bfc5"; ctx.fillText(print.index>=0 && print.index<9?String(print.index+1):"",256,729);
    if(print.selected){
      // A small committed-choice mark, never a frame or a hover effect.
      ctx.save();ctx.strokeStyle="#ffc18f";ctx.lineWidth=7;ctx.lineCap="round";ctx.shadowColor="#000";ctx.shadowBlur=8;
      ctx.beginPath();ctx.moveTo(35,43);ctx.lineTo(46,55);ctx.lineTo(69,25);ctx.stroke();ctx.restore();
    }
    if(print.sacrifice)drawOffering(ctx,print.sacrifice);
    ctx.restore(); this.texture.update(true);
  }
  dispose(): void { this.disposed=true; this.finish?.(); this.image.onload=null; this.image.onerror=null; this.texture.dispose(); }
}
