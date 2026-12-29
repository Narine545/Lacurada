import type { Scene } from "@babylonjs/core/scene";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { material, textureFromCanvas } from "./RitualChamber";
import { canvas } from "./textures";
import { mulberry32 } from "../game/types";
import { SCALE_POSITION, SCALE_PLAQUE, BELL_AREA } from "./tableLayout";

/** Quiet foreground objects with actual depth: a brass balance and a desk bell.
 * The controls above them remain native DOM buttons/meters. */
export class TableFurniture {
  private beam: TransformNode;
  private pans: TransformNode[]=[];
  private bell: TransformNode;
  private scale=0;
  private angle=0;
  private ringing=0;
  constructor(private scene: Scene) {
    const brass=material(scene,"Tarnished warm brass","#71502c",.02);
    const [metalCanvas, metalContext]=canvas(256), noise=mulberry32(2718), pixels=metalContext.createImageData(256,256);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const k=.75+.15*Math.sin(x*.07)+.06*Math.sin(y*1.7)+(noise()-.5)*.13,i=(y*256+x)*4;
      pixels.data[i]=100*k;pixels.data[i+1]=84*k;pixels.data[i+2]=58*k;pixels.data[i+3]=255;
    }
    metalContext.putImageData(pixels,0,0);brass.diffuseTexture=textureFromCanvas(scene,metalCanvas,"Brushed, oxidised brass");
    brass.specularColor=Color3.FromHexString("#2f2515"); brass.specularPower=56; brass.roughness=.28;
    const dark=material(scene,"Dark bell plinth","#241e17",.04), edge=material(scene,"Ivory scale plaque","#93886c",.015);
    const metal=(name:string,x:number,y:number,z:number,diameter:number,height:number,mat:StandardMaterial=brass) => {
      const mesh=CreateCylinder(name,{diameter,height,tessellation:16},scene);mesh.position.set(x,y,z);mesh.material=mat;mesh.isPickable=false;return mesh;
    };
    // World +X is the Reader's LEFT. Both decks are across on world -X.
    const sx=SCALE_POSITION.x, sz=SCALE_POSITION.z, bx=BELL_AREA.x, bz=BELL_AREA.z;
    metal("Balance foot",sx,.11,sz,.64,.16);
    metal("Balance stem",sx,.85,sz,.065,1.4);
    for(const y of [.34,.47,1.44]) metal("Turned brass collar",sx,y,sz,.14,.045);
    const finial=CreateSphere("Balance finial",{diameter:.18,segments:12},scene);finial.position.set(sx,1.62,sz);finial.material=brass;finial.isPickable=false;
    this.beam=new TransformNode("Balance beam — five lives either way",scene);this.beam.position.set(sx,1.49,sz);
    const arm=CreateBox("Weighted balance arm",{width:1.55,height:.045,depth:.055},scene);arm.parent=this.beam;arm.material=brass;arm.isPickable=false;
    for(const sign of [-1,1]){
      const pan=new TransformNode("Suspended balance pan",scene);pan.parent=this.beam;pan.position.x=sign*.68;this.pans.push(pan);
      for(const dx of [-.14,.14]){
        const chain=metal("Fine balance chain",0,0,0,.012,.57);chain.parent=pan;chain.position.set(dx,-.29,0);
      }
      const dish=CreateCylinder("Shallow brass weighing dish",{diameterTop:.48,diameterBottom:.27,height:.065,tessellation:20},scene);
      dish.parent=pan;dish.position.y=-.60;dish.material=brass;dish.isPickable=false;
      for(let i=0;i<3;i++){
        const tooth=CreateCylinder("Tooth on the balance",{diameterTop:.025,diameterBottom:.075,height:.13,tessellation:5},scene);
        tooth.parent=pan;tooth.position.set((i-1)*.09,-.49,(i%2-.5)*.08);tooth.rotation.z=(i-1)*.4;tooth.material=edge;tooth.isPickable=false;
      }
    }
    const plaque=CreateBox("The ten notches plaque",{width:1.58,height:.025,depth:.77},scene);plaque.position.set(SCALE_PLAQUE.x,.027,SCALE_PLAQUE.z);plaque.material=dark;plaque.isPickable=false;
    const bellBase=CreateCylinder("Bell's dark wooden foot",{diameter:1.0,height:.11,tessellation:32},scene);bellBase.position.set(bx,.08,bz);bellBase.material=dark;bellBase.isPickable=false;
    this.bell=new TransformNode("The Reader's brass bell",scene);this.bell.position.set(bx,.16,bz);
    const skirt=CreateCylinder("Bell skirt",{diameterTop:.40,diameterBottom:.79,height:.30,tessellation:32},scene);skirt.parent=this.bell;skirt.position.y=.15;skirt.material=brass;skirt.isPickable=false;
    const dome=CreateSphere("Bell dome",{diameter:.43,slice:.5,segments:24},scene);dome.parent=this.bell;dome.position.y=.29;dome.material=brass;dome.isPickable=false;
    const lip=CreateTorus("Worn lip of the bell",{diameter:.77,thickness:.045,tessellation:32},scene);lip.parent=this.bell;lip.position.y=.015;lip.material=brass;lip.isPickable=false;
    const knob=CreateSphere("Bell button",{diameter:.12,segments:12},scene);knob.parent=this.bell;knob.position.y=.57;knob.material=brass;knob.isPickable=false;
    // A closed book is a book, not a second, decorative duplicate of the hand.
    const pages=material(scene,"Closed book page edges","#655c43",.04),leather=material(scene,"Worn green book leather","#283126",.05);
    for(const [y,w,d,h,mat] of [[.10,1.04,.69,.12,pages],[.03,1.10,.75,.035,leather],[.18,1.10,.75,.035,leather]] as const){
      const book=CreateBox("Closed ledger",{width:w,height:h,depth:d},scene);book.position.set(4.8,y,-2.9);book.rotation.y=-.13;book.material=mat;book.isPickable=false;
    }
  }
  setScale(value:number): void { this.scale=Math.max(-5,Math.min(5,value)); }
  ring(): void { this.ringing=1; }
  update(dt:number,reduced:boolean): void {
    this.angle+=(this.scale*.042-this.angle)*(reduced?1:1-Math.exp(-dt*7));
    this.beam.rotation.z=this.angle;for(const pan of this.pans)pan.rotation.z=-this.angle;
    this.ringing=Math.max(0,this.ringing-dt*2.7);
    this.bell.rotation.z=reduced?0:Math.sin(this.ringing*33)*this.ringing*.06;
  }
}
