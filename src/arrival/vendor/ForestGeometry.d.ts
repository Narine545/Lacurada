import type {Batch} from './ForestBatch.js';
export function bough(b:Batch,p:number[],az:number,len:number,wid:number,options?:Record<string,unknown>):void;
export function cards(b:Batch,x:number,y:number,z:number,w:number,h:number,n:number,yaw:number,uv:number[],options?:Record<string,unknown>):void;
export function hanging(b:Batch,p0:number[],p1:number[],drop:number,uv:number[],options?:Record<string,unknown>):void;
export function groundRoot(b:Batch,x:number,y:number,z:number,a:number,start:number,len:number,radius:number,rng:()=>number,options?:Record<string,unknown>):number[][];
export function trunk(b:Batch,options:Record<string,unknown>):{centre:(height:number)=>number[];radius:(angle:number,height:number)=>number};
export function bracket(b:Batch,p:number[],az:number,radius:number,options?:Record<string,unknown>):void;
export function mushroom(b:Batch,x:number,y:number,z:number,h:number,radius:number,rng:()=>number,options?:Record<string,unknown>):void;
export function boulder(b:Batch,x:number,y:number,z:number,scale:number,yaw:number,seed:number,options?:Record<string,unknown>):void;
