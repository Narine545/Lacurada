/** One approach, not CastleMage's explorable forest graph. Coordinates are
 * metres: the cottage faces +Z; the decorative portal is behind the visitor. */
export const APPROACH_KEY="lacurada.shop-approach.v1";
export const WALK_SPEED=2.65;
export const EYE_HEIGHT=1.68;
export const HOUSE={front:-8.6,back:-18,width:8.5,floor:.45} as const;
export const HOUSE_YAW=-.34;
const HC=Math.cos(HOUSE_YAW),HS=Math.sin(HOUSE_YAW);
export function houseLocal(x:number,z:number):{x:number;z:number} {const d=z-HOUSE.front;return{x:HC*x-HS*d,z:HOUSE.front+HS*x+HC*d};}
export function houseWorld(x:number,z:number):{x:number;z:number} {const d=z-HOUSE.front;return{x:HC*x+HS*d,z:HOUSE.front-HS*x+HC*d};}
export const START={x:0,z:14,yaw:Math.PI,pitch:-.11} as const;
export type WalkArea="forest"|"shop"|"cellar";
export interface WalkState {version:1;complete:boolean;x:number;z:number;yaw:number;pitch:number;door:boolean;cellar:boolean;pendingSeed?:number}
export const freshWalk=(pendingSeed?:number):WalkState=>({version:1,complete:false,...START,door:false,cellar:false,...(pendingSeed===undefined?{}:{pendingSeed:pendingSeed>>>0})});
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
export function valueNoise(x:number,z:number):number {
  const hash=(a:number,b:number)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v);};
  const ix=Math.floor(x),iz=Math.floor(z),sx=x-ix,sz=z-iz,u=sx*sx*(3-2*sx),v=sz*sz*(3-2*sz);
  return (hash(ix,iz)*(1-u)+hash(ix+1,iz)*u)*(1-v)+(hash(ix,iz+1)*(1-u)+hash(ix+1,iz+1)*u)*v;
}
export function groundHeight(x:number,z:number):number {
  // An unbroken walking ribbon; banks rise instead of a hidden cliff/fence.
  const bank=Math.min(1,Math.max(0,(Math.abs(x)-1.65)/3));
  return (valueNoise(x*.21,z*.21)-.5)*.42*bank+bank*.22;
}
export function areaAt(z:number,x=0):WalkArea {const q=houseLocal(x,z);return q.z<-18.25?"cellar":q.z<HOUSE.front+.12?"shop":"forest";}
export function floorHeight(x:number,z:number):number {
  const q=houseLocal(x,z);
  if(z<HOUSE.front+.5){
    if(q.z<-18.1)return HOUSE.floor-Math.min(2.45,(-18.1-q.z)*.52);
    if(q.z<HOUSE.front)return HOUSE.floor;
  }
  if(z<-6.8)return HOUSE.floor*clamp((-6.8-z)/1.8,0,1);
  return groundHeight(x,z);
}
export interface WalkRect {x0:number;x1:number;z0:number;z1:number;name:string}
export const SHOP_SOLIDS:readonly WalkRect[]=[
  {x0:-.80,x1:3.75,z0:-15.15,z1:-14.24,name:"counter"},
  {x0:-4.10,x1:-2.50,z0:-17.8,z1:-11.65,name:"upper-stair"},
  {x0:3.43,x1:4.12,z0:-13.3,z1:-9.8,name:"east-cabinets"},
  {x0:-3.99,x1:-2.35,z0:-10.43,z1:-9.8,name:"front-cabinet"},
  {x0:-3.1,x1:1.25,z0:-17.95,z1:-17.28,name:"back-shelves"},
];
function clear(x:number,z:number,state:Pick<WalkState,"door"|"cellar">):boolean {
  const r=.26;
  if(z>18.1)return false;
  const q=houseLocal(x,z);
  if(q.z>HOUSE.front+.5){
    const half=z<-6.7?2.7:1.52;
    return Math.abs(x)<=half-r;
  }
  ({x,z}=q);
  if(z<-23.02)return false;
  // Real front-wall aperture, not a distance teleport into a closed building.
  if(z>HOUSE.front-.42)return state.door && Math.abs(x)<.77-r;
  if(z<-17.95){
    if(!state.cellar || Math.abs(x-2.95)>.74-r)return false;
    return true;
  }
  if(x<-4.12+r || x>4.12-r)return false;
  for(const wall of SHOP_SOLIDS)if(x>wall.x0-r && x<wall.x1+r && z>wall.z0-r && z<wall.z1+r)return false;
  return true;
}
/** Swept, substepped circle/rectangle constraints. Diagonal motion slides along
 * furniture; a slow frame cannot tunnel through the counter or locked stair. */
export function moveVisitor(state:WalkState,dx:number,dz:number):{x:number;z:number} {
  let{x,z}=state;const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));
  for(let i=0;i<steps;i++){
    if(clear(x+dx/steps,z,state))x+=dx/steps;
    if(clear(x,z+dz/steps,state))z+=dz/steps;
  }
  return{x,z};
}
export type WalkTarget="front-door"|"stairs"|"cellar-door"|null;
const LOCAL_TARGETS={
  "front-door":{x:0,y:1.65,z:HOUSE.front+.12,label:"Войти в лавку"},
  stairs:{x:-3.27,y:1.55,z:-11.5,label:"На второй этаж"},
  "cellar-door":{x:2.95,y:1.55,z:-17.9,label:"Открыть дверь в подвал"},
} as const;
export const TARGETS=Object.fromEntries(Object.entries(LOCAL_TARGETS).map(([id,p])=>[id,{...p,...houseWorld(p.x,p.z)}])) as Record<Exclude<WalkTarget,null>,{x:number;y:number;z:number;label:string}>;
export function nearestTarget(state:WalkState):WalkTarget {
  const area=areaAt(state.z,state.x),dirX=Math.sin(state.yaw),dirZ=Math.cos(state.yaw);
  let target:WalkTarget=null,best=2.65;
  for(const[id,p]of Object.entries(TARGETS)){
    if(id==="front-door" && (state.door || area!=="forest"))continue;
    if(id==="cellar-door" && (state.cellar || houseLocal(state.x,state.z).z>-15.4))continue;
    if(id==="stairs" && area!=="shop")continue;
    const dx=p.x-state.x,dz=p.z-state.z,d=Math.hypot(dx,dz);
    if(d<best && (dx*dirX+dz*dirZ)/Math.max(.01,d)>.24){best=d;target=id as WalkTarget;}
  }
  return target;
}
export function normalizeWalk(value:unknown):WalkState {
  const v=value && typeof value==="object"?value as Partial<WalkState>:{};
  if(v.version!==1)return freshWalk();
  const finite=(n:unknown)=>typeof n==="number" && Number.isFinite(n);
  const base=freshWalk(finite(v.pendingSeed)?v.pendingSeed:undefined);
  const candidate={...base,complete:v.complete===true,door:v.door===true,cellar:v.cellar===true,
    x:finite(v.x)?clamp(v.x!,-8,8):base.x,z:finite(v.z)?clamp(v.z!,-25,18.1):base.z,
    yaw:finite(v.yaw)?v.yaw!%(Math.PI*2):base.yaw,pitch:finite(v.pitch)?clamp(v.pitch!,-1.1,1.05):base.pitch};
  if(!clear(candidate.x,candidate.z,candidate) && !candidate.complete)return {...base,door:candidate.door,cellar:candidate.cellar};
  return candidate;
}
let memory:WalkState|undefined;
export function hasWalkSave():boolean {try{return localStorage.getItem(APPROACH_KEY)!==null || memory!==undefined;}catch{return memory!==undefined;}}
export function readWalk():WalkState {try{const raw=localStorage.getItem(APPROACH_KEY);return raw?normalizeWalk(JSON.parse(raw)):memory??freshWalk();}catch{return memory??freshWalk();}}
export function saveWalk(state:WalkState):void {memory={...state};try{localStorage.setItem(APPROACH_KEY,JSON.stringify(state));}catch{/* The walk remains playable with blocked storage. */}}
export function consumeWalkSeed():void {if(!hasWalkSave())return;const state=readWalk();delete state.pendingSeed;saveWalk(state);}
