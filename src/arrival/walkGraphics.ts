// CastleMage preset values (MIT © 2026 Narine545), isolated to the approach.
// They never recreate a filter over the original table/card illustrations.
export const WALK_GRAPHICS_KEY="lacurada.walk-graphics.v1";
export const WALK_GRAPHICS_EVENT="lacurada:walk-graphics";
export const WALK_PRESETS=[
  {id:"crisp",label:"Чёткий HD",height:0,colorSteps:255,dither:.22,scanlines:0,bloom:.24},
  {id:"psx360",label:"PSX · 360p",height:360,colorSteps:36,dither:.40,scanlines:.025,bloom:.30},
  {id:"ps1",label:"PS1 · 1997",height:256,colorSteps:31,dither:.58,scanlines:.042,bloom:.34},
] as const;
export interface WalkGraphics {preset:typeof WALK_PRESETS[number]["id"];air:boolean;contactAO:boolean;scale:number}
export const DEFAULT_WALK_GRAPHICS:Readonly<WalkGraphics>={preset:"crisp",air:true,contactAO:true,scale:1};
export function normalizeWalkGraphics(value:unknown):WalkGraphics {
  const v=value && typeof value==="object"?value as Partial<WalkGraphics>:{};
  return {preset:WALK_PRESETS.find(p=>p.id===v.preset)?.id??"crisp",air:typeof v.air==="boolean"?v.air:true,contactAO:typeof v.contactAO==="boolean"?v.contactAO:true,scale:[1,2/3,.5].includes(v.scale!)?v.scale!:1};
}
let memory:WalkGraphics|undefined;
export function readWalkGraphics():WalkGraphics {try{return normalizeWalkGraphics(JSON.parse(localStorage.getItem(WALK_GRAPHICS_KEY)??"null"));}catch{return memory??{...DEFAULT_WALK_GRAPHICS};}}
export function saveWalkGraphics(value:WalkGraphics):void {memory=normalizeWalkGraphics(value);try{localStorage.setItem(WALK_GRAPHICS_KEY,JSON.stringify(memory));}catch{}window.dispatchEvent(new CustomEvent(WALK_GRAPHICS_EVENT,{detail:memory}));}
export function walkGraphicsControls():string {
  const p=readWalkGraphics();return `<div class="walk-graphics-controls"><label>Лес и лавка<select data-walk-preset aria-label="Графический пресет леса и лавки">${WALK_PRESETS.map(v=>`<option value="${v.id}" ${v.id===p.preset?"selected":""}>${v.label}</option>`).join("")}</select></label><label>Масштаб рендера<select data-walk-scale aria-label="Масштаб рендера прогулки"><option value="1" ${p.scale===1?"selected":""}>100%</option><option value="0.6666666666666666" ${p.scale===2/3?"selected":""}>67%</option><option value="0.5" ${p.scale===.5?"selected":""}>50%</option></select></label><label><input type="checkbox" data-walk-air ${p.air?"checked":""}> Воздух и дальний туман</label><label><input type="checkbox" data-walk-ao ${p.contactAO?"checked":""}> Локальные контактные тени</label><small>Только прогулка. Цвета карточных иллюстраций не меняются.</small></div>`;
}
export function bindWalkGraphics(root:HTMLElement):void {
  const get=<T extends Element>(s:string)=>root.querySelector<T>(s);
  get<HTMLSelectElement>("[data-walk-preset]")?.addEventListener("change",e=>saveWalkGraphics({...readWalkGraphics(),preset:(e.target as HTMLSelectElement).value as WalkGraphics["preset"]}));
  get<HTMLSelectElement>("[data-walk-scale]")?.addEventListener("change",e=>saveWalkGraphics({...readWalkGraphics(),scale:Number((e.target as HTMLSelectElement).value)}));
  for(const[s,key]of[["[data-walk-air]","air"],["[data-walk-ao]","contactAO"]] as const)get<HTMLInputElement>(s)?.addEventListener("change",e=>saveWalkGraphics({...readWalkGraphics(),[key]:(e.target as HTMLInputElement).checked}));
}
