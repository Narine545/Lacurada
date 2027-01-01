import {dialogueFont,DIALOGUE_FONTS,prepareDialogueFonts} from "./dialogueFonts";
export const TEXT_STYLE_KEY="lacurada.dialogue-style.v2";
export const TEXT_STYLE_EVENT="lacurada:text-style";
export const TEXT_PALETTES=[
  {id:"retro-clash",name:"Retro Clash",ink:"#FBF0D6",reply:"#F69550",edge:"#132B32"},
  {id:"amber-wine",name:"Янтарь / вино",ink:"#F7B538",reply:"#F4CDD2",edge:"#780116"},
  {id:"mist-cobalt",name:"Светлый / кобальт",ink:"#EDF1F5",reply:"#99B6FF",edge:"#0145F2"},
  {id:"gold-forest",name:"Золото / хвоя",ink:"#FEC700",reply:"#B1DEC5",edge:"#02462E"},
  {id:"citron-charcoal",name:"Цитрон / уголь",ink:"#C3D809",reply:"#EFEDE6",edge:"#222022"},
  {id:"paper-crimson",name:"Бумага / кармин",ink:"#EFEDE6",reply:"#FF989D",edge:"#CD0000"},
] as const;
export interface TextStyle {
  palette:string;ink:string;reply:string;edge:string;font:string;replyFont:string;
  size:number;leading:number;width:number;outline:number;shadow:number;backdrop:number;blur:number;
  motion:"calm"|"expressive"|"off";accents:boolean;
}
export const DEFAULT_TEXT_STYLE:Readonly<TextStyle>={palette:"retro-clash",ink:"#FBF0D6",reply:"#F69550",edge:"#132B32",font:"neucha",replyFont:"pangolin",size:32,leading:1.25,width:.84,outline:.65,shadow:.8,backdrop:.62,blur:6,motion:"calm",accents:true};
const hex=(v:unknown,fallback:string)=>typeof v==="string" && /^#[0-9a-f]{6}$/i.test(v)?v.toUpperCase():fallback;
const number=(v:unknown,fallback:number,min:number,max:number)=>typeof v==="number" && Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
const font=(v:unknown,fallback:string)=>typeof v==="string" && DIALOGUE_FONTS.some(f=>f.id===v)?v:fallback;
export function normalizeTextStyle(value:unknown):TextStyle {
  const v=value && typeof value==="object"?value as Partial<TextStyle>:{};
  const preset=TEXT_PALETTES.find(p=>p.id===v.palette)??(v.palette==="custom"?undefined:TEXT_PALETTES[0]);
  const base=preset?{...DEFAULT_TEXT_STYLE,palette:preset.id,ink:preset.ink,reply:preset.reply,edge:preset.edge}:DEFAULT_TEXT_STYLE;
  const ink=hex(v.ink,base.ink),reply=hex(v.reply,base.reply),edge=hex(v.edge,base.edge);
  return {palette:preset && ink===preset.ink && reply===preset.reply && edge===preset.edge?preset.id:"custom",ink,reply,edge,
    font:font(v.font,base.font),replyFont:font(v.replyFont,base.replyFont),
    size:number(v.size,base.size,22,48),leading:number(v.leading,base.leading,1.05,1.6),width:number(v.width,base.width,.65,.96),
    outline:number(v.outline,base.outline,0,2),shadow:number(v.shadow,base.shadow,0,1),backdrop:number(v.backdrop,base.backdrop,0,1),blur:number(v.blur,base.blur,0,16),
    motion:v.motion==="off" || v.motion==="expressive"?v.motion:"calm",accents:typeof v.accents==="boolean"?v.accents:true};
}
/** Old one-colour defaults are NOT preserved as the new default. An explicitly
 * chosen custom ink survives; equal old voice colours gain a distinct answer. */
export function migrateTextStyle(value:unknown):TextStyle {
  const v=value && typeof value==="object"?value as Partial<TextStyle>:{};
  if(v.palette==="amber-wine" && v.ink?.toUpperCase()==="#F7B538" && v.reply?.toUpperCase()==="#F7B538")return {...DEFAULT_TEXT_STYLE};
  const p=TEXT_PALETTES.find(p=>p.id===v.palette);
  return normalizeTextStyle({...v,reply:v.reply===v.ink?p?.reply??DEFAULT_TEXT_STYLE.reply:v.reply});
}
export function paletteTextStyle(id:string,current:TextStyle):TextStyle {
  const p=TEXT_PALETTES.find(p=>p.id===id);return p?{...current,palette:p.id,ink:p.ink,reply:p.reply,edge:p.edge}:current;
}
let memory:TextStyle|undefined;
export function readTextStyle():TextStyle {
  try {
    const raw=localStorage.getItem(TEXT_STYLE_KEY);if(raw)return normalizeTextStyle(JSON.parse(raw));
    const old=localStorage.getItem("lacurada.dialogue-style.v1");return old?migrateTextStyle(JSON.parse(old)):memory??{...DEFAULT_TEXT_STYLE};
  }catch{return memory??{...DEFAULT_TEXT_STYLE};}
}
export function applyTextStyle(style:TextStyle):void {
  const root=document.documentElement;
  root.dataset.textPalette=style.palette;root.dataset.textMotion=style.motion;root.dataset.textAccents=String(style.accents);
  const properties={"--dialogue-ink":style.ink,"--dialogue-reply":style.reply,"--dialogue-edge":style.edge,"--spoken":dialogueFont(style.font).family,"--reply-font":dialogueFont(style.replyFont).family,
    "--dialogue-size":`${style.size}px`,"--dialogue-leading":String(style.leading),"--dialogue-width":String(style.width),"--dialogue-outline":`${style.outline}px`,
    "--dialogue-veil":String(style.backdrop),"--dialogue-blur":`${style.blur}px`,
    "--dialogue-shadow":style.shadow===0?"none":`0 1px 1px #000,0 2px 3px rgba(0,0,0,${style.shadow}),0 5px 14px rgba(0,0,0,${style.shadow*.8})`};
  for(const[key,value]of Object.entries(properties))root.style.setProperty(key,value);
  prepareDialogueFonts(style.font,style.replyFont);
}
export function saveTextStyle(value:TextStyle):TextStyle {
  const style=normalizeTextStyle(value);memory=style;
  try{localStorage.setItem(TEXT_STYLE_KEY,JSON.stringify(style));}catch{/* Live comparison still works in this tab. */}
  applyTextStyle(style);window.dispatchEvent(new CustomEvent<TextStyle>(TEXT_STYLE_EVENT,{detail:style}));return style;
}
/** Pair measurement, not certification of text over a moving scene. */
export function textContrast(a:string,b:string):number {
  const luminance=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
  const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
