import type { Scene } from "@babylonjs/core/scene";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { surface } from "./craftedGeometry";
import { AuntPortraitColour } from "./AuntPortraitColour";

import { AUNT_FRAME, CROSSED_FRAME, portraitUVs, AuntExpressionFade, type AuntExpression } from "./AuntPortraitComposition";
export type { AuntExpression } from "./AuntPortraitComposition";
export const AUNT_PORTRAITS: Record<AuntExpression,string> = {
  calm: new URL("../assets/visit/Сидит умиротворённо закрыв глаза_new.webp",import.meta.url).href,
  talk: new URL("../assets/visit/Чтото говорит_new.webp",import.meta.url).href,
  explain: new URL("../assets/visit/Объясняет правила_new.webp",import.meta.url).href,
  laugh: new URL("../assets/visit/Смех 1_new.webp",import.meta.url).href,
  crossed: new URL("../assets/visit/Скрестила руки_new.webp",import.meta.url).href,
  crossedTalk: new URL("../assets/visit/Руки скрещены говорит 1_new.webp",import.meta.url).href,
  crossedReply: new URL("../assets/visit/Руки скрещены говорит 2_new.webp",import.meta.url).href,
  dreamy: new URL("../assets/visit/Руки скрещены о чём то мечтательно говорит прикрыв глаза_new.webp",import.meta.url).href,
  amused: new URL("../assets/visit/Прикрывает улыбку закрыв глааза_new.webp",import.meta.url).href,
  facepalm: new URL("../assets/visit/Делает фейспалм.webp",import.meta.url).href,
  leaning: new URL("../assets/visit/Чуть подаётся вперёд в кресле говоря что-то.webp",import.meta.url).href,
  relaxed: new URL("../assets/visit/Откинулась в расслабленной позе руки за голловой смотрит как на жертву_new.webp",import.meta.url).href,
};
// One world-space composition. Eleven originals map 1:1; the differently sized
// crossed-arms source uses a tiny proportional UV crop, never a stretched woman.
// The real table hides the painted foreground; no pixels are keyed out.
const HALF_WIDTH=4.3, TOP=3.55, BOTTOM=TOP-8.6*AUNT_FRAME.height/AUNT_FRAME.width, Z=-4.75;
export class AuntPortrait {
  private root:TransformNode;
  private textures=new Map<AuntExpression,Texture>();
  private requested:AuntExpression="calm";
  private room:Mesh;
  private baseColour:AuntPortraitColour;
  private overColour:AuntPortraitColour;
  private base: StandardMaterial;
  private over: StandardMaterial;
  private overlay: Mesh;
  private fade=new AuntExpressionFade();
  constructor(private scene:Scene) {
    this.root=new TransformNode("Responsive aunt composition — anchored to table height",scene);
    const calm=this.texture("calm");
    const matte=(name:string)=>{
      const m=new StandardMaterial(name,scene);m.disableLighting=true;m.diffuseColor.set(0,0,0);m.specularColor.set(0,0,0);m.emissiveTexture=calm;return m;
    };
    this.base=matte("User's aunt portrait — opaque original");this.over=matte("Aunt expression — quiet crossfade");this.over.alpha=0;
    this.baseColour=new AuntPortraitColour(this.base);this.overColour=new AuntPortraitColour(this.over);
    const picture=(name:string,z:number)=>{
      const mesh=surface(name,scene,[HALF_WIDTH,TOP,z,-HALF_WIDTH,TOP,z,-HALF_WIDTH,BOTTOM,z,HALF_WIDTH,BOTTOM,z],[0,1,2,0,2,3],[0,1,1,1,1,0,0,0]);mesh.parent=this.root;return mesh;
    };
    this.room=picture("Aunt and stone room — user's complete illustration",Z);this.room.material=this.base;this.room.isPickable=false;
    this.room.metadata={auntIllustration:true,userArtwork:true,auntOriginalColour:1,auntExpression:"calm",auntOpacity:1};
    this.overlay=picture("Aunt's authored expressions",Z+.002);this.overlay.material=this.over;this.overlay.isPickable=false;this.overlay.isVisible=false;
    this.overlay.metadata={auntOriginalColour:1,auntExpression:"calm",auntOpacity:0};
    // Stretch only the quiet boundary pixels outside the photograph, never
    // another copy of the woman. All twelve pictures use the registered frame.
    for(const side of[-1,1]){
      const x0=side===1?14:-HALF_WIDTH,x1=side===1?HALF_WIDTH:-14,u=side===1?0:1;
      const wall=surface("Stone room — quiet outer wall",scene,[x0,TOP,Z,x1,TOP,Z,x1,BOTTOM,Z,x0,BOTTOM,Z],[0,1,2,0,2,3],[u,1,u,1,u,0,u,0]);wall.material=this.base;wall.isPickable=false;wall.parent=this.root;
    }
    const upper=surface("Stone room — upper darkness",scene,[14,14,Z,-14,14,Z,-14,TOP,Z,14,TOP,Z],[0,1,2,0,2,3],[0,1,1,1,1,1,0,1]);upper.material=this.base;upper.isPickable=false;upper.parent=this.root;
    scene.metadata={...scene.metadata,auntExpression:"calm"};
  }
  private texture(expression:AuntExpression):Texture {
    let texture=this.textures.get(expression);
    if(!texture){
      texture=new Texture(AUNT_PORTRAITS[expression],this.scene);texture.anisotropicFilteringLevel=8;
      Object.assign(texture,portraitUVs(expression==="crossed"?CROSSED_FRAME:AUNT_FRAME));texture.wrapU=texture.wrapV=Texture.CLAMP_ADDRESSMODE;
    }else this.textures.delete(expression);
    this.textures.set(expression,texture);return texture;
  }
  set(expression:AuntExpression):void {this.requested=expression;this.texture(expression);this.fade.request(expression);}
  private trimTextures():void {
    // Twelve full-resolution RGBA plates must not all occupy GPU memory. Retain
    // current/target/requested plus one recently used pose; never evict a fade.
    for(const [expression,texture]of this.textures){
      if(this.textures.size<=4)break;
      if(expression===this.fade.current || expression===this.fade.target || expression===this.requested)continue;
      this.textures.delete(expression);texture.dispose();
    }
  }
  update(dt:number,reduced:boolean,scene:Scene):void {
    const canvas=scene.getEngine().getRenderingCanvas(),w=canvas?.clientWidth??1440,h=canvas?.clientHeight??900;
    // The portrait camera has much more vertical room. Enlarge the same
    // composition around table height, not around the face or a cropped mask.
    const scale=w<760 && h>w?Math.min(1.65,.88*h/w):1;this.root.scaling.set(scale,scale,1);
    this.fade.update(dt,reduced,expression=>this.textures.get(expression)?.isReady()===true);
    this.base.emissiveTexture=this.textures.get(this.fade.current)!;this.over.emissiveTexture=this.textures.get(this.fade.target)!;
    this.baseColour.expression=this.fade.current;this.overColour.expression=this.fade.target;
    this.overlay.isVisible=this.fade.active;this.over.alpha=this.fade.active?this.fade.alpha:0;
    this.room.metadata.auntExpression=this.fade.current;
    this.overlay.metadata.auntExpression=this.fade.target;this.overlay.metadata.auntOpacity=this.over.alpha;
    scene.metadata.auntExpression=this.fade.target;this.trimTextures();
  }
}
