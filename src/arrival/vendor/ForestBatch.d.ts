import type {Scene} from '@babylonjs/core/scene';
import type {Material} from '@babylonjs/core/Materials/material';
import type {Mesh} from '@babylonjs/core/Meshes/mesh';
export interface BatchStyle {tint:number[];moss:number;ao:number;sway:number;fox:number;warm:number}
export class Batch implements BatchStyle {
 n:number;m:number;pos:Float32Array;nor:Float32Array;uv:Float32Array;col:Uint8Array;aux:Uint8Array;idx:Uint32Array;
 tint:number[];moss:number;ao:number;sway:number;fox:number;warm:number;
 set(style:Partial<BatchStyle>):this;
 v(x:number,y:number,z:number,nx:number,ny:number,nz:number,u:number,v:number,ao?:number,sway?:number,moss?:number,shade?:number):number;
 t(a:number,b:number,c:number):void;
 quad(a:number[],b:number[],c:number[],d:number[],normal:number[],uv:number[][],options?:Record<string,unknown>):void;
 tri(a:number[],b:number[],c:number[],normal:number[],uv:number[][]):void;
 tube(path:number[][],radii:number[],options?:Record<string,unknown>):void;
 box(center:number[],half:number[],axes:number[][],uvMetres?:number,options?:Record<string,unknown>):void;
 lathe(x:number,y:number,z:number,profile:number[][],sides?:number,options?:Record<string,unknown>):void;
 skin(rows:number,cols:number,at:(i:number,j:number)=>Record<string,unknown>,out:(p:number[])=>number[],options?:Record<string,unknown>):void;
 toMesh(name:string,scene:Scene,material:Material,options?:Record<string,unknown>):Mesh|null;
}
export class LightField {warm:number[][];fox:number[][];lamps:number[][];addWarm(x:number,y:number,z:number,radius?:number,power?:number):void;addFox(x:number,y:number,z:number,radius?:number,power?:number):void;}
export class CellSet {constructor(size:number,ox:number,oz:number);at(x:number,z:number):Batch;toMeshes(name:string,scene:Scene,material:Material,options?:Record<string,unknown>):Mesh[];}
