import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Layers/effectLayerSceneComponent";
import { TABLE } from "./tableLayout";
import {TableContactAO} from "./TableContactAO";
import { AuntPortrait, type AuntExpression } from "./AuntPortrait";
import { softDotCanvas } from "./textures";
import { roundedSlab, surface, turned } from "./craftedGeometry";

export function textureFromCanvas(scene: Scene, source: HTMLCanvasElement, name: string): DynamicTexture {
  const texture = new DynamicTexture(name, { width: source.width, height: source.height }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  texture.getContext().drawImage(source, 0, 0); texture.update(false); return texture;
}
export function material(scene: Scene, name: string, color: string, glow = 0): StandardMaterial {
  const mat = new StandardMaterial(name, scene);mat.diffuseColor=Color3.FromHexString(color);
  mat.specularColor.set(.025,.02,.014);mat.emissiveColor=mat.diffuseColor.scale(glow);mat.roughness=.88;mat.maxSimultaneousLights=6;
  return mat;
}
/** A crafted walnut table in a quiet sitting room. No floating sigil decals,
 * dust emitters, ground smoke, primitive candle clusters or balance props. */
export class RitualChamber {
  readonly shadow: ShadowGenerator;
  readonly glow: GlowLayer;
  readonly dot: DynamicTexture;
  readonly altar: TransformNode;
  readonly contactAO:TableContactAO;
  private portrait?: AuntPortrait;
  private lastTime=0;
  constructor(private scene: Scene, balanced: boolean, atHome=true) {
    this.dot=textureFromCanvas(scene,softDotCanvas(),"Local impact softness");
    this.altar=new TransformNode("Aunt's walnut card table",scene);
    const ambient=new HemisphericLight("Blue hour in the sitting room",new Vector3(-.3,1,.2),scene);
    ambient.diffuse=Color3.FromHexString("#d7d5ce");ambient.groundColor=Color3.FromHexString("#4b3e32");ambient.intensity=.88;
    const key=new DirectionalLight("Shaded light over the table",new Vector3(.12,-1,-.24),scene);key.position.set(-1.4,6.5,2.6);
    key.diffuse=Color3.FromHexString("#ffe0ae");key.intensity=1.10;key.shadowMinZ=.4;key.shadowMaxZ=16;
    this.shadow=new ShadowGenerator(balanced?512:1024,key);this.shadow.usePercentageCloserFiltering=true;
    this.shadow.filteringQuality=ShadowGenerator.QUALITY_LOW;this.shadow.bias=.001;this.shadow.normalBias=.012;this.shadow.setDarkness(.25);
    this.glow=new GlowLayer("Warm halation at the wicks only",scene,{mainTextureRatio:balanced?.25:.5,blurKernelSize:28});this.glow.intensity=.24;
    // Restrict glow to explicitly registered flames; a non-emitting table must
    // never grow an additive outline when a card moves over it.
    const wood=material(scene,"Hand-rubbed walnut, satin not plastic","#d5c3a5",.025);
    wood.diffuseTexture=new Texture(new URL("../assets/visit/walnut.webp",import.meta.url).href,scene);
    wood.diffuseTexture.anisotropicFilteringLevel=16;
    wood.bumpTexture=new Texture(new URL("../assets/visit/walnut-normal.webp",import.meta.url).href,scene);wood.bumpTexture.level=.35;
    wood.specularColor.set(.12,.085,.05);wood.specularPower=70;
    this.contactAO=new TableContactAO(wood);
    const top=roundedSlab("Walnut top — rounded corners, worn bevel and ogee edge",scene,TABLE.width,TABLE.depth,TABLE.centerZ,
      [[0,.08,.32],[-.025,.035,.32],[-.08,0,.32],[-.17,.025,.32],[-.21,.07,.32],[-.25,.085,.30]]);
    top.parent=this.altar;top.material=wood;top.receiveShadows=true;
    const edge=material(scene,"Deep end grain of the moulded apron","#5e3520",.015);edge.diffuseTexture=wood.diffuseTexture;edge.specularColor.set(.08,.05,.025);
    const apron=roundedSlab("Continuous rounded walnut apron",scene,TABLE.width-.26,TABLE.depth-.26,TABLE.centerZ,
      [[-.23,0,.3],[-.27,.02,.3],[-.44,.09,.3],[-.50,.13,.3]]);apron.parent=this.altar;apron.material=edge;apron.receiveShadows=true;
    for(const x of[-4.05,4.05])for(const z of[-3.7,2.65]){
      const leg=turned("Turned cabriole foot",scene,[[.15,-.42],[.18,-.49],[.20,-.54],[.16,-.62],[.12,-.74],[.15,-.92],[.12,-1.16],[.08,-1.65],[.13,-1.72],[.12,-1.82]],40);
      leg.position.set(x,0,z);leg.material=edge;leg.parent=this.altar;
    }
    this.shadow.addShadowCaster(top);this.shadow.addShadowCaster(apron);
    if(atHome)this.portrait=new AuntPortrait(scene);
    else {
    const room=surface("Seated aunt and sitting room — illustrated matte, not a rigged model",scene,
      [4.8,3.8,-4.75,-4.8,3.8,-4.75,-4.8,-1.6,-4.75,4.8,-1.6,-4.75],[0,1,2,0,2,3],[0,1,1,1,1,0,0,0]);
    const roomMat=material(scene,"Evening in the aunt's sitting room","#ffffff");roomMat.disableLighting=true;
    roomMat.diffuseColor.set(0,0,0);roomMat.emissiveTexture=new Texture(new URL("../assets/visit/room.webp",import.meta.url).href,scene);
    room.material=roomMat;room.metadata={auntIllustration:true};
    // Continue the quiet outer wall pixels, not a second enlarged copy of the
    // entire room (which duplicated the lamp and aunt at wide aspect ratios).
    for(const side of[-1,1]){
      const x0=side===1?14:-4.8,x1=side===1?4.8:-14,u=side===1?0:1;
      const wall=surface("Quiet continuation of the sitting-room wall",scene,[x0,3.8,-4.75,x1,3.8,-4.75,x1,-1.6,-4.75,x0,-1.6,-4.75],[0,1,2,0,2,3],[u,1,u,1,u,0,u,0]);wall.material=roomMat;
    }
    // Quiet ceiling continuation keeps portrait windows filled without
    // enlarging the aunt or clipping the bent tip of her hat at the top.
    const ceiling=surface("Quiet upper sitting-room wall",scene,
      [14,14,-4.75,-14,14,-4.75,-14,3.8,-4.75,14,3.8,-4.75],[0,1,2,0,2,3],[0,1,1,1,1,1,0,1]);ceiling.material=roomMat;
    }
  }
  setAuntExpression(expression:AuntExpression):void {this.portrait?.set(expression);}
  update(time:number,reducedMotion:boolean):void {this.portrait?.update(Math.min(.1,Math.max(0,time-this.lastTime)),reducedMotion,this.scene);this.lastTime=time;}
  setQuality(balanced:boolean):void {this.shadow.getShadowMap()?.resize(balanced?512:1024);}
}
