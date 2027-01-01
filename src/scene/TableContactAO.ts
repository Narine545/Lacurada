import {MaterialPluginBase} from "@babylonjs/core/Materials/materialPluginBase";
import type {StandardMaterial} from "@babylonjs/core/Materials/standardMaterial";
import type {UniformBuffer} from "@babylonjs/core/Materials/uniformBuffer";
import type {Mesh} from "@babylonjs/core/Meshes/mesh";
import {VertexBuffer} from "@babylonjs/core/Buffers/buffer";

export interface PaperContact {x:number;z:number;width:number;depth:number;angle:number;height:number;strength:number}
export interface RoundContact {x:number;z:number;radius:number;strength:number}
const smooth=(a:number,b:number,value:number)=>{const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);};
/** Adapted from CastleMage's receiver-domain localAO (MIT, Narine545).
 * No fallback/global floor, no colour cast and no shading below the receiver.
 * See public/licenses/CastleMage-MIT.txt. Coordinates/normals are mesh-local. */
export function localContactLight(y:number,ny:number,floor:number,radius=.14,strength=.36):number {
  const distance=y-floor;
  if(!Number.isFinite(floor) || distance<-.02 || distance>=radius || ny>=.85)return 1;
  return 1-strength*(1-smooth(0,radius,distance));
}
export function bakeLocalContact(mesh:Mesh,sampleSurface:(x:number,z:number)=>number,radius=.14,strength=.36):void {
  const p=mesh.getVerticesData(VertexBuffer.PositionKind),n=mesh.getVerticesData(VertexBuffer.NormalKind);if(!p || !n)return;
  const colours:number[]=[];
  for(let i=0;i<p.length;i+=3){const value=localContactLight(p[i+1],n[i+1],sampleSurface(p[i],p[i+2]),radius,strength);colours.push(value,value,value,1);}
  mesh.setVerticesData(VertexBuffer.ColorKind,colours);mesh.useVertexColors=true;
}
/** CPU reference for the height-aware paper footprint used by the shader. */
export function paperContactLight(x:number,z:number,paper:PaperContact):number {
  const c=Math.cos(paper.angle),s=Math.sin(paper.angle),dx=x-paper.x,dz=z-paper.z;
  const qx=Math.abs(c*dx-s*dz)-paper.width/2,qz=Math.abs(s*dx+c*dz)-paper.depth/2;
  const d=Math.hypot(Math.max(0,qx),Math.max(0,qz))+Math.min(Math.max(qx,qz),0),h=Math.max(0,paper.height);
  return 1-paper.strength*Math.exp(-h*3.6)*(1-smooth(-.012,(.035+h*.42)*3,d));
}
export const MAX_PAPER_CONTACTS=14;
const paperNames=Array.from({length:MAX_PAPER_CONTACTS},(_,i)=>[`paperFoot${i}`,`paperPose${i}`]).flat();
const roundNames=Array.from({length:4},(_,i)=>`roundFoot${i}`);
const names=[...paperNames,...roundNames];
const EMPTY:PaperContact={x:0,z:0,width:0,depth:0,angle:0,height:0,strength:0};

/** Analytic, achromatic contact AO on ONE receiver: the actual walnut top.
 * No screen-space buffer, fullscreen vignette, source-art mask or post-filter.
 * Footprints follow live cards through attacks, movement, burning and flight. */
export class TableContactAO extends MaterialPluginBase {
  papers:readonly PaperContact[]=[];
  rounds:readonly RoundContact[]=[];
  strength=1;
  constructor(material:StandardMaterial){super(material,"Walnut only — local contact occlusion",160,{},true,true);}
  override getClassName():string{return "TableContactAO";}
  override getUniforms(){
    return {ubo:names.map(name=>({name,size:4,type:"vec4"})),fragment:`#ifndef UNIFORMBUFFERS\n${names.map(n=>`uniform vec4 ${n};`).join("\n")}\n#endif`};
  }
  override bindForSubMesh(buffer:UniformBuffer):void {
    for(let i=0;i<MAX_PAPER_CONTACTS;i++){
      const p=this.papers[i]??EMPTY;
      buffer.updateFloat4(`paperFoot${i}`,p.x,p.z,p.width/2,p.depth/2);
      buffer.updateFloat4(`paperPose${i}`,Math.cos(p.angle),Math.sin(p.angle),Math.max(0,p.height),p.strength*this.strength);
    }
    for(let i=0;i<4;i++){
      const p=this.rounds[i];buffer.updateFloat4(`roundFoot${i}`,p?.x??0,p?.z??0,p?.radius??0,(p?.strength??0)*this.strength);
    }
  }
  override getCustomCode(kind:string):Record<string,string>|null {
    if(kind!=="fragment")return null;
    return {CUSTOM_FRAGMENT_DEFINITIONS:`
      float paperOcclusion(vec2 point,vec4 foot,vec4 pose){
        if(pose.w<0.001)return 1.0;
        vec2 delta=point-foot.xy;
        vec2 q=abs(mat2(pose.x,pose.y,-pose.y,pose.x)*delta)-foot.zw;
        float distance=length(max(q,vec2(0.0)))+min(max(q.x,q.y),0.0);
        float soft=(0.035+pose.z*0.42)*3.0;
        return 1.0-pose.w*exp(-pose.z*3.6)*(1.0-smoothstep(-0.012,soft,distance));
      }
      float roundOcclusion(vec2 point,vec4 foot){
        if(foot.w<0.001)return 1.0;
        float d=length(point-foot.xy)-foot.z;
        return 1.0-foot.w*(1.0-smoothstep(-0.025,0.21,d));
      }`,
      CUSTOM_FRAGMENT_BEFORE_FOG:`
        float topDomain=(1.0-smoothstep(0.01,0.055,abs(vPositionW.y)))*smoothstep(0.65,0.92,normalize(vNormalW).y);
        if(topDomain>0.001){
          float localAO=1.0;
          ${Array.from({length:MAX_PAPER_CONTACTS},(_,i)=>`localAO*=paperOcclusion(vPositionW.xz,paperFoot${i},paperPose${i});`).join("\n")}
          ${roundNames.map(name=>`localAO*=roundOcclusion(vPositionW.xz,${name});`).join("\n")}
          color.rgb*=mix(1.0,max(0.22,localAO),topDomain);
        }`};
  }
}
