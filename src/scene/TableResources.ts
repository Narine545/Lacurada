import type {Scene} from "@babylonjs/core/scene";
import type {Mesh} from "@babylonjs/core/Meshes/mesh";
import {TransformNode} from "@babylonjs/core/Meshes/transformNode";
import {VertexBuffer} from "@babylonjs/core/Buffers/buffer";
import {Color3} from "@babylonjs/core/Maths/math.color";
import {Vector3} from "@babylonjs/core/Maths/math.vector";
import {material,textureFromCanvas,type RitualChamber} from "./RitualChamber";
import {surface,turned,cord} from "./craftedGeometry";
import {canvas} from "./textures";
import {bakeLocalContact,type RoundContact} from "./TableContactAO";

export const RESOURCE_AREAS={
  bones:{x:2.22,y:.20,z:2.24,width:.85,depth:.70},
  ash:{x:3.23,y:.14,z:2.17,width:.92,depth:.92},
} as const;
export const DISPLAY_BONES=16;
const ease=(p:number)=>{const t=Math.max(0,Math.min(1,p));return t*t*(3-2*t);};
const noise=(n:number)=>{const value=Math.sin(n*127.1+311.7)*43758.5453;return value-Math.floor(value);};
const boneProfile=[[0,0],[.025,.027],[.075,.058],[.13,.062],[.21,.038],[.36,.025],[.55,.024],[.73,.033],[.84,.053],[.91,.065],[.975,.037],[1,0]] as const;
function boneRadius(t:number):number {
  for(let i=1;i<boneProfile.length;i++)if(t<=boneProfile[i][0]){
    const[a,r]=boneProfile[i-1],[b,s]=boneProfile[i];return r+(s-r)*ease((t-a)/(b-a));
  }
  return 0;
}
/** A continuous, asymmetrical cortical shaft and two grooved epiphyses, not
 * spheres joined to a cylinder. A real cross-section changes along its bend. */
export function carvedBone(scene:Scene,index:number):Mesh {
  const positions:number[]=[],uvs:number[]=[],indices:number[]=[],colours:number[]=[],length=.55+noise(index)*.13,rows=40,sides=28;
  for(let i=0;i<=rows;i++){
    const t=i/rows,radius=boneRadius(t),end=Math.max(1-ease(t/.24),ease((t-.75)/.25));
    for(let j=0;j<=sides;j++){
      const a=j/sides*Math.PI*2,groove=1-end*.20*Math.exp(-(Math.cos(a)**2)*14);
      const r=radius*groove*(1+.026*Math.sin(a*5+t*13+index));
      const y=Math.cos(a)*r*.79+.015*Math.sin(t*Math.PI),z=Math.sin(a)*r+.013*Math.sin(t*5+index)*Math.sin(t*Math.PI);
      positions.push((t-.5)*length,y,z);uvs.push(j/sides,t);
      const cleft=end*.14*Math.exp(-(Math.cos(a)**2)*20),shade=1-cleft-Math.max(0,-Math.cos(a))*.16;
      colours.push(shade,shade,shade,1);
      if(i && j){const d=i*(sides+1)+j,b=d-1,a=b-sides-1,c=d-sides-1;indices.push(a,c,b,b,c,d);}
    }
  }
  const mesh=surface(`Carved cortical bone ${index+1} — paired knuckles and bent shaft`,scene,positions,indices,uvs);
  mesh.setVerticesData(VertexBuffer.ColorKind,colours);mesh.useVertexColors=true;return mesh;
}
const ashHeight=(r:number,a:number)=>.049+.12*Math.max(0,1-r*r)**1.8+Math.sin(a*5+r*22)*.005*(1-r);
function ashMound(scene:Scene):Mesh {
  const p:number[]=[],uv:number[]=[],ix:number[]=[],colours:number[]=[],rings=16,sides=56;
  for(let row=0;row<=rings;row++)for(let j=0;j<=sides;j++){
    const r=row/rings,a=j/sides*Math.PI*2,irregular=1+.045*Math.sin(a*7)+.035*Math.sin(a*13+1);
    p.push(Math.cos(a)*r*.34*irregular,ashHeight(r,a),Math.sin(a)*r*.34*irregular);uv.push(.5+Math.cos(a)*r*.5,.5+Math.sin(a)*r*.5);
    const value=.49+noise(row*131+j)*.22;colours.push(value,value,value,1);
    if(row && j){const b=row*(sides+1)+j,a=b-sides-1;ix.push(a,b,b-1,a,b-1,a-1);}
  }
  const mesh=surface("Powdered ash — uneven crown, cooled crust and fine granules",scene,p,ix,uv);mesh.setVerticesData(VertexBuffer.ColorKind,colours);mesh.useVertexColors=true;return mesh;
}
interface BonePiece {mesh:Mesh;home:Vector3;angle:number;mix:number}
/** Physical resources live on the player's LEFT edge (+X), outside all lanes,
 * candles and both right-hand decks. Exact counts are native hover/focus
 * labels over these objects; they are no longer permanent HUD counters. */
export class TableResources {
  private root:TransformNode;
  private bones:BonePiece[]=[];
  private ash:Mesh;
  private flakes:Mesh[]=[];
  private boneCount=0;
  private ashCount=0;
  private ashMix=0;
  private dirty=true;
  constructor(private scene:Scene,room:RitualChamber){
    this.root=new TransformNode("Bones and cooled ash at the left edge of the real table",scene);
    const ivory=material(scene,"Dry cortical ivory — pores, marrow stains and satin wear","#c1ae8b",.018);ivory.specularColor.set(.045,.037,.025);ivory.specularPower=55;
    const[image,c]=canvas(256),pixels=c.createImageData(256,256);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const value=.92+noise(y*256+x)*.07+Math.sin(x*.28+y*.026)*.015,i=(y*256+x)*4;
      pixels.data[i]=255*value;pixels.data[i+1]=249*value;pixels.data[i+2]=227*value;pixels.data[i+3]=255;
    }
    c.putImageData(pixels,0,0);c.strokeStyle="#a9957522";c.lineWidth=.7;
    for(let i=0;i<55;i++){const x=noise(i+11)*256,y=noise(i+90)*256;c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+1,y+7,x-2,y+14,x+1,y+23);c.stroke();}
    ivory.diffuseTexture=textureFromCanvas(scene,image,"Fine longitudinal cortical pores");
    const area=RESOURCE_AREAS.bones;
    for(let i=0;i<DISPLAY_BONES;i++){
      const layer=Math.floor(i/4),a=(i%4)*Math.PI/2+layer*.83,ring=.15-layer*.016;
      const mesh=carvedBone(scene,i);mesh.parent=this.root;mesh.material=ivory;mesh.receiveShadows=true;mesh.isPickable=false;room.shadow.addShadowCaster(mesh);
      const home=new Vector3(area.x+Math.cos(a)*ring,.044+layer*.052,area.z+Math.sin(a)*ring*.9);
      const angle=a+.55+(noise(i+41)-.5)*.48;mesh.metadata={physicalResource:"bone",piece:i};
      this.bones.push({mesh,home,angle,mix:0});mesh.setEnabled(false);
    }
    const dishRoot=new TransformNode("Ash dish — shallow chased pewter with a rolled worn lip",scene);dishRoot.parent=this.root;dishRoot.position.set(RESOURCE_AREAS.ash.x,0,RESOURCE_AREAS.ash.z);dishRoot.rotation.y=.11;dishRoot.scaling.setAll(.88);
    const pewter=material(scene,"Smoked pewter, not gold or glossy plastic","#42494e",.012);pewter.specularColor=Color3.FromHexString("#657078");pewter.specularPower=95;pewter.roughness=.64;
    const[metal,mc]=canvas(256);mc.fillStyle="#929998";mc.fillRect(0,0,256,256);
    for(let i=0;i<1800;i++){const x=noise(i+710)*256,y=noise(i+5710)*256,r=.25+noise(i+910)*1.3;mc.fillStyle=i%3?"#161e2325":"#e0ded713";mc.beginPath();mc.ellipse(x,y,r*2.1,r,0,0,Math.PI*2);mc.fill();}
    pewter.diffuseTexture=textureFromCanvas(scene,metal,"Hammered pewter patina and fingertip wear");
    const dish=turned("Hand-raised ash dish — hollow bowl and returned rim",scene,
      [[0,.009],[.20,.009],[.29,.013],[.35,.025],[.405,.059],[.456,.096],[.475,.109],[.487,.104],[.489,.094],[.475,.085],[.458,.083],[.410,.048],[.345,.021],[.27,.004],[0,.004]],80,
      (r,y,a)=>r*(1+.004*Math.sin(a*37+y*60)+.003*Math.cos(a*13)));
    dish.material=pewter;dish.parent=dishRoot;dish.receiveShadows=true;dish.metadata={physicalResource:"ash-dish",hollow:true};room.shadow.addShadowCaster(dish);
    bakeLocalContact(dish,(x,z)=>Math.hypot(x,z)<.49?0:NaN,.09,.38);
    const soot=material(scene,"Cooled paper ash and the fractured blackened rim","#827d72",.01);soot.specularColor.set(.012,.012,.012);
    this.ash=ashMound(scene);this.ash.parent=dishRoot;this.ash.material=soot;this.ash.receiveShadows=true;this.ash.metadata={physicalResource:"ash"};
    // A few torn, cupped paper remnants with actual lifted edges; finer flecks
    // sit in the mound instead of filling the room with a particle fog.
    const char=material(scene,"Carbonised paper — charcoal outside, pale broken fibres","#383934",.005);char.backFaceCulling=false;
    for(let i=0;i<28;i++){
      const a=i*2.399,r=.15+noise(i+53)*.73,x=Math.cos(a)*r*.30,z=Math.sin(a)*r*.30,size=.017+noise(i+10)*.054;
      const flake=surface(`Torn cupped ash flake ${i+1}`,scene,[-size,0,-size*.55,size*.7,.004,-size*.62,size,.012,size*.55,-size*.65,.006,size*.83,0,-.006,0],[0,4,1,1,4,2,2,4,3,3,4,0],[0,0,1,0,1,1,0,1,.5,.5]);
      flake.parent=dishRoot;flake.position.set(x,ashHeight(r,a)+.004,z);flake.rotation.y=a;flake.material=char;flake.receiveShadows=true;this.flakes.push(flake);
    }
    // Chased grooves on the bowl are geometry; no floating icon/number plate.
    for(let j=0;j<2;j++){
      const radius=.445-j*.019,path=Array.from({length:97},(_,i)=>{const a=i/96*Math.PI*2;return new Vector3(Math.cos(a)*radius,.079-j*.013,Math.sin(a)*radius);});
      const line=cord(`Fine concentric chasing in the pewter ${j+1}`,scene,path,.0016,6,true);line.parent=dishRoot;line.material=pewter;
    }
    this.update(0,true);
  }
  setAmounts(bones:number,ash:number):void {
    const b=Math.max(0,Math.floor(bones)),a=Math.max(0,Math.floor(ash));
    if(b===this.boneCount && a===this.ashCount)return;
    this.boneCount=b;this.ashCount=a;this.dirty=true;
  }
  contacts():RoundContact[] {
    return [{x:RESOURCE_AREAS.bones.x,z:RESOURCE_AREAS.bones.z,radius:.40,strength:this.boneCount>0?.19:0},
      {x:RESOURCE_AREAS.ash.x,z:RESOURCE_AREAS.ash.z,radius:.32,strength:.48}];
  }
  update(dt:number,reduced:boolean):void {
    let moving=false;
    for(const[pieceIndex,piece]of this.bones.entries()){
      const target=pieceIndex<Math.min(DISPLAY_BONES,this.boneCount)?1:0;
      if(reduced)piece.mix=target;
      else piece.mix+=Math.sign(target-piece.mix)*Math.min(Math.abs(target-piece.mix),Math.max(0,dt)*4.5);
      const progress=ease(piece.mix);piece.mesh.setEnabled(progress>.001);
      if(progress>0){piece.mesh.position.copyFrom(piece.home);piece.mesh.position.y+=(1-progress)*.19;piece.mesh.scaling.setAll(.78*(.62+progress*.38));piece.mesh.rotation.set((1-progress)*.3,piece.angle+(1-progress)*.18,0);}
      moving ||= piece.mix!==target;
    }
    const target=this.ashCount>0?Math.min(1,.43+this.ashCount*.055):0;
    this.ashMix=reduced?target:this.ashMix+(target-this.ashMix)*(1-Math.exp(-Math.max(0,dt)*7));
    this.ash.setEnabled(this.ashMix>.005);this.ash.scaling.y=.35+this.ashMix*.65;
    this.flakes.forEach((flake,i)=>flake.setEnabled(i<Math.min(28,this.ashCount*3) && this.ashMix>.08));
    if(this.dirty || moving){this.scene.metadata={...this.scene.metadata,tableResources:{bones:this.boneCount,ash:this.ashCount,shownBones:Math.min(DISPLAY_BONES,this.boneCount),leftEdge:true}};this.dirty=false;}
  }
  dispose():void {this.root.dispose(false,false);}
}
