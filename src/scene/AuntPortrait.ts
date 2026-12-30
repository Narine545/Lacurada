import type { Scene } from "@babylonjs/core/scene";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { surface } from "./craftedGeometry";
import { AuntPortraitLight } from "./AuntPortraitLight";

export type AuntExpression = "calm" | "talk" | "explain" | "laugh";
export const AUNT_PORTRAITS: Record<AuntExpression,string> = {
  calm: new URL("../assets/visit/Сидит умиротворённо закрыв глаза_new.webp",import.meta.url).href,
  talk: new URL("../assets/visit/Чтото говорит_new.webp",import.meta.url).href,
  explain: new URL("../assets/visit/Объясняет правила_new.webp",import.meta.url).href,
  laugh: new URL("../assets/visit/Смех 1_new.webp",import.meta.url).href,
};
// One identical, uncropped composition for every authored expression. The real
// table hides the painted foreground; no black pixels are keyed out of the art.
const HALF_WIDTH=4.3, TOP=3.55, BOTTOM=TOP-8.6*1536/2752, Z=-4.75;
export class AuntPortrait {
  private root:TransformNode;
  private textures: Record<AuntExpression,Texture>;
  private base: StandardMaterial;
  private over: StandardMaterial;
  private overlay: Mesh;
  private current: AuntExpression = "calm";
  private requested: AuntExpression = "calm";
  private target: AuntExpression = "calm";
  private mix=1;
  constructor(scene:Scene) {
    this.root=new TransformNode("Responsive aunt composition — anchored to table height",scene);
    this.textures=Object.fromEntries(Object.entries(AUNT_PORTRAITS).map(([key,url])=>{
      const t=new Texture(url,scene);t.anisotropicFilteringLevel=8;return[key,t];
    })) as Record<AuntExpression,Texture>;
    const matte=(name:string)=>{
      const m=new StandardMaterial(name,scene);m.disableLighting=true;m.diffuseColor.set(0,0,0);m.specularColor.set(0,0,0);m.emissiveTexture=this.textures.calm;new AuntPortraitLight(m);return m;
    };
    this.base=matte("User's aunt portrait — opaque original");this.over=matte("Aunt expression — quiet crossfade");this.over.alpha=0;
    const picture=(name:string,z:number)=>{
      const mesh=surface(name,scene,[HALF_WIDTH,TOP,z,-HALF_WIDTH,TOP,z,-HALF_WIDTH,BOTTOM,z,HALF_WIDTH,BOTTOM,z],[0,1,2,0,2,3],[0,1,1,1,1,0,0,0]);mesh.parent=this.root;return mesh;
    };
    const room=picture("Aunt and stone room — user's complete illustration",Z);room.material=this.base;room.isPickable=false;room.metadata={auntIllustration:true,userArtwork:true};
    this.overlay=picture("Aunt's authored expressions",Z+.002);this.overlay.material=this.over;this.overlay.isPickable=false;this.overlay.isVisible=false;
    // Stretch only the quiet boundary pixels outside the photograph, never
    // another copy of the woman. All four pictures share these wall pixels.
    for(const side of[-1,1]){
      const x0=side===1?14:-HALF_WIDTH,x1=side===1?HALF_WIDTH:-14,u=side===1?0:1;
      const wall=surface("Stone room — quiet outer wall",scene,[x0,TOP,Z,x1,TOP,Z,x1,BOTTOM,Z,x0,BOTTOM,Z],[0,1,2,0,2,3],[u,1,u,1,u,0,u,0]);wall.material=this.base;wall.isPickable=false;wall.parent=this.root;
    }
    const upper=surface("Stone room — upper darkness",scene,[14,14,Z,-14,14,Z,-14,TOP,Z,14,TOP,Z],[0,1,2,0,2,3],[0,1,1,1,1,1,0,1]);upper.material=this.base;upper.isPickable=false;upper.parent=this.root;
    scene.metadata={...scene.metadata,auntExpression:"calm"};
  }
  set(expression:AuntExpression):void {this.requested=expression;}
  update(dt:number,reduced:boolean,scene:Scene):void {
    const canvas=scene.getEngine().getRenderingCanvas(),w=canvas?.clientWidth??1440,h=canvas?.clientHeight??900;
    // The portrait camera has much more vertical room. Enlarge the same
    // composition around table height, not around the face or a cropped mask.
    const scale=w<760 && h>w?Math.min(1.65,.88*h/w):1;this.root.scaling.set(scale,scale,1);
    if(this.requested!==this.target && this.textures[this.requested].isReady()){
      if(this.mix>.5){this.current=this.target;this.base.emissiveTexture=this.textures[this.current];}
      this.target=this.requested;this.over.emissiveTexture=this.textures[this.target];this.mix=0;this.overlay.isVisible=true;
    }
    if(this.mix<1){
      this.mix=reduced?1:Math.min(1,this.mix+dt/.24);this.over.alpha=this.mix*this.mix*(3-2*this.mix);
      if(this.mix===1){this.current=this.target;this.base.emissiveTexture=this.textures[this.current];this.overlay.isVisible=false;this.over.alpha=0;}
    }
    scene.metadata.auntExpression=this.target;
  }
}
