import type { Scene } from "@babylonjs/core/scene";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TweenManager } from "./tween";
import type { BoardFrame, BoardUnit, GameEvent } from "../game/types";
import { unitHas } from "../game/combatEngine";
import { ALL_CARDS, cardDef } from "../game/cards";
import { attackValue } from "../game/sigils";
import { HeldCardTexture } from "./HeldCardTexture";
import { sacrificePrint } from "./sacrificePrint";
import { surface, paperSurface } from "./craftedGeometry";
import { textureFromCanvas } from "./RitualChamber";
import { boardPoint, laneRect, BOARD_SIZE, type BoardCardProjection } from "./tableLayout";
import type { Point, Quad } from "../ui/projective";
import { canvas } from "./textures";
import { CardSurfaceEffects } from "./CardSurfaceEffects";
import { CardEmbers } from "./CardEmbers";
import { airbornePose, strikePose, smoothStep } from "./cardPresentation";

type Row="queue"|"enemy"|"player";
interface Leaf {
  mesh:Mesh;material:StandardMaterial;print:HeldCardTexture;fx:CardSurfaceEffects;
  shadow:Mesh;shadowMaterial:StandardMaterial;unit:BoardUnit;row:Row;lane:number;
  home:Vector3;width:number;depth:number;born:number;airborne:boolean;animating:boolean;
  printSignature:string;hidden:boolean;ready:boolean;
}
/** Stock, printed marks, contact shadows, heat and flecks share the world's
 * depth buffer. The native hit target follows the actual raised/tilted face. */
export class TableBoard {
  private leaves=new Map<number,Leaf>();
  private ink:Mesh;
  private inkMaterial:StandardMaterial;
  private inkTexture;
  private inkCanvas;
  private inkContext;
  private inkSignature="";
  private motionTags=new Set<string>();
  private shadowTexture:DynamicTexture;
  private embers:CardEmbers;
  private time=0;
  private reduced=false;
  private generation=0;
  constructor(private scene:Scene,private tweens:TweenManager,private impact:(strength:number)=>void=()=>{}) {
    [this.inkCanvas,this.inkContext]=canvas(BOARD_SIZE.width*2,BOARD_SIZE.height*2);
    this.inkTexture=textureFromCanvas(scene,this.inkCanvas,"Worn straight table inlays");this.inkTexture.hasAlpha=true;
    this.inkMaterial=new StandardMaterial("Ink absorbed into walnut, not an overlay",scene);
    this.inkMaterial.diffuseTexture=this.inkTexture;this.inkMaterial.useAlphaFromDiffuseTexture=true;
    this.inkMaterial.disableLighting=true;this.inkMaterial.diffuseColor.set(0,0,0);this.inkMaterial.emissiveTexture=this.inkTexture;
    this.inkMaterial.specularColor.set(0,0,0);this.inkMaterial.emissiveColor.set(0,0,0);
    this.ink=this.plane("Twelve marks in the actual wood",0,0,BOARD_SIZE.width,BOARD_SIZE.height,-.020);this.ink.material=this.inkMaterial;
    this.shadowTexture=new DynamicTexture("Soft rectangular paper contact shadow",{width:192,height:288},scene,true,Texture.TRILINEAR_SAMPLINGMODE);this.shadowTexture.hasAlpha=true;
    const c=this.shadowTexture.getContext();c.clearRect(0,0,192,288);
    c.shadowColor="#000";c.shadowBlur=19;c.fillStyle="#000d";c.fillRect(23,28,146,232);c.shadowBlur=9;c.fillRect(27,32,138,224);this.shadowTexture.update(false);
    this.embers=new CardEmbers(scene);
    this.update({playerBoard:[null,null,null,null],enemyBoard:[null,null,null,null],queue:[null,null,null,null],bones:0,scale:0});
  }
  private plane(name:string,x:number,y:number,w:number,h:number,above=0):Mesh {
    return surface(name,this.scene,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].flatMap(([a,b])=>boardPoint(a,b,above)),[0,1,2,0,2,3],[0,1,1,1,1,0,0,0]);
  }
  private paper(name:string,width:number,depth:number,segments=10):Mesh {
    const mesh=paperSurface(name,this.scene,width,depth,segments);
    mesh.isPickable=false;mesh.renderingGroupId=1;return mesh;
  }
  private create(unit:BoardUnit,row:Row,lane:number,printData:ConstructorParameters<typeof HeldCardTexture>[1]):Leaf {
    const r=laneRect(row,lane),width=r.width/BOARD_SIZE.width*4.8,depth=r.height/BOARD_SIZE.height*5.4,home=new Vector3(...boardPoint(r.x+r.width/2,r.y+r.height/2,.014));
    const mesh=this.paper(`Table stock:${unit.uid}`,width,depth),material=new StandardMaterial(`Matte table print:${unit.uid}`,this.scene);
    material.diffuseColor.set(1,1,1);material.emissiveColor.set(.16,.14,.11);material.specularColor.set(.035,.03,.02);material.specularPower=64;material.backFaceCulling=false;
    const fx=new CardSurfaceEffects(material,unit.uid);
    const print=new HeldCardTexture(this.scene,printData,()=>{const l=this.leaves.get(unit.uid);if(l){l.ready=true;l.born=this.time;}},1);
    material.diffuseTexture=print.texture;mesh.material=material;mesh.position.copyFrom(home);mesh.receiveShadows=true;mesh.metadata={boardFace:unit.uid};
    const shadow=this.paper(`Paper shadow:${unit.uid}`,width*1.15,depth*1.15,1),shadowMaterial=new StandardMaterial(`Contact shadow:${unit.uid}`,this.scene);
    shadowMaterial.diffuseTexture=this.shadowTexture;shadowMaterial.useAlphaFromDiffuseTexture=true;shadowMaterial.diffuseColor.set(0,0,0);shadowMaterial.specularColor.set(0,0,0);shadowMaterial.disableLighting=true;shadowMaterial.disableDepthWrite=true;shadowMaterial.alpha=.55;shadow.material=shadowMaterial;shadow.metadata={cardShadow:unit.uid};
    return{mesh,material,print,fx,shadow,shadowMaterial,unit,row,lane,home,width,depth,born:this.time,airborne:false,animating:false,printSignature:"",hidden:false,ready:false};
  }
  update(frame:BoardFrame,selected:number|null=null,sacrifices:readonly number[]=[],valid:readonly number[]=[],bloodPrice=0):void {
    const keep=new Set<number>();
    for(const row of["queue","enemy","player"] as const){
      const units=row==="queue"?frame.queue:row==="enemy"?frame.enemyBoard:frame.playerBoard;
      units.forEach((unit,lane)=>{
        if(!unit)return;keep.add(unit.uid);
        const attack=row==="queue"?cardDef(unit.defId).attack+unit.attackBonus:attackValue(unit,row,lane,frame,ALL_CARDS);
        const sacrifice=sacrificePrint(unit,row==="player" && selected!==null && bloodPrice>0,sacrifices.includes(unit.uid));
        const printData={defId:unit.defId,attack,health:unit.health,index:-1,sacrifice},signature=JSON.stringify(printData);
        let leaf=this.leaves.get(unit.uid);if(!leaf){leaf=this.create(unit,row,lane,printData);this.leaves.set(unit.uid,leaf);}
        const r=laneRect(row,lane);leaf.home.set(...boardPoint(r.x+r.width/2,r.y+r.height/2,.014));
        const flying=row!=="queue" && unitHas(unit,"airborne");if(flying && !leaf.airborne)leaf.born=this.time;
        leaf.unit=unit;leaf.row=row;leaf.lane=lane;leaf.airborne=flying;
        if(leaf.printSignature!==signature){leaf.print.update(printData);leaf.printSignature=signature;}
        leaf.mesh.metadata={...leaf.mesh.metadata,sacrifice:sacrifice??null,airborne:leaf.airborne};
      });
    }
    for(const[uid,leaf]of this.leaves)if(!keep.has(uid)){this.destroy(leaf);this.leaves.delete(uid);}
    this.updateInk(selected,sacrifices,valid);this.updateVisuals(this.time,this.reduced);
  }
  private rest(leaf:Leaf):void {
    leaf.mesh.position.copyFrom(leaf.home);leaf.mesh.rotation.setAll(0);leaf.mesh.scaling.setAll(1);
    if(leaf.airborne){const p=airbornePose(this.time,leaf.unit.uid,this.reduced),arrival=this.reduced?1:smoothStep((this.time-leaf.born)/.38);leaf.mesh.position.y+=p.lift*arrival;leaf.mesh.rotation.x=p.pitch*arrival;leaf.mesh.rotation.z=p.roll*arrival;}
  }
  updateVisuals(time:number,reduced:boolean):void {
    this.time=time;this.reduced=reduced;this.embers.update(time);
    for(const leaf of this.leaves.values()){
      if(!leaf.animating)this.rest(leaf);
      const height=Math.max(0,leaf.mesh.position.y-leaf.home.y),fade=leaf.fx.burn<0?1:1-smoothStep((leaf.fx.burn-.38)/.62);
      leaf.shadow.position.set(leaf.mesh.position.x-.025-height*.12,.041,leaf.mesh.position.z+.022+height*.26);leaf.shadow.rotation.y=leaf.mesh.rotation.y;
      leaf.shadow.scaling.setAll(1+Math.min(.16,height*.38));leaf.shadowMaterial.alpha=(leaf.airborne ? .62 : .48)*fade;
      const visible=leaf.ready && !leaf.hidden;leaf.mesh.isVisible=visible;leaf.shadow.isVisible=visible && fade>.005;
      leaf.mesh.metadata.floatHeight=height;leaf.mesh.metadata.burnProgress=leaf.fx.burn;
    }
  }
  project(project:(p:Vector3)=>Point):BoardCardProjection[] {
    return [...this.leaves.values()].filter(l=>l.ready && !l.hidden).map(l=>{
      l.mesh.computeWorldMatrix(true);const w=l.width/2,d=l.depth/2;
      const face=[[w,0,-d],[-w,0,-d],[-w,0,d],[w,0,d]].map(p=>project(Vector3.TransformCoordinates(new Vector3(...p),l.mesh.getWorldMatrix()))) as Quad;
      return{uid:l.unit.uid,row:l.row,lane:l.lane,face,airborne:l.airborne};
    });
  }
  private updateInk(selected: number | null, sacrifices: readonly number[], valid: readonly number[]): void {
    const signature=JSON.stringify([selected!==null,sacrifices,valid]);if(signature===this.inkSignature)return;this.inkSignature=signature;
    const ctx=this.inkContext;ctx.save();ctx.clearRect(0,0,this.inkCanvas.width,this.inkCanvas.height);ctx.scale(2,2);
    for(const row of ["queue","enemy","player"] as const){
      const labelY=row==="queue"?29:row==="enemy"?287:575;
      ctx.save();ctx.font='600 16px "Cormorant Garamond"';ctx.textAlign="left";ctx.fillStyle="#d7e8e3f0";
      ctx.shadowColor="#061b23";ctx.shadowBlur=4;ctx.shadowOffsetY=1.5;
      ctx.fillText(row==="queue"?"ТЁТИНА ОЧЕРЕДЬ":row==="enemy"?"СТОРОНА ТЁТИ":"ТВОЯ СТОРОНА",36,labelY);ctx.restore();
      for(let lane=0;lane<4;lane++){
        const r=laneRect(row,lane),active=row==="player" && valid.includes(lane);
        // A dark keyline plus warm inlay survives distant perspective and
        // busy walnut grain. This ink still lives BELOW every piece of stock.
        ctx.fillStyle=active?"#eed39d20":"#e8d6b20d";ctx.fillRect(r.x+2,r.y+2,r.width-4,r.height-4);
        ctx.setLineDash(row==="queue"?[8,6]:[]);ctx.strokeStyle="#100b08db";ctx.lineWidth=6.4;
        ctx.strokeRect(r.x+1,r.y+1,r.width-2,r.height-2);
        ctx.strokeStyle=active?"#ffe1a4":row==="queue"?"#c8bb9cd9":"#edd4a9e8";ctx.lineWidth=active?3.8:3.1;
        ctx.strokeRect(r.x+1,r.y+1,r.width-2,r.height-2);ctx.setLineDash([]);
        ctx.strokeStyle=active?"#ffe5b8":"#ead6b5dc";ctx.lineWidth=2.6;
        const x=r.x+7,y=r.y+7,w=r.width-14,h=r.height-14,c=13;
        ctx.beginPath();ctx.moveTo(x,y+c);ctx.lineTo(x,y);ctx.lineTo(x+c,y);ctx.moveTo(x+w-c,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w,y+c);
        ctx.moveTo(x,y+h-c);ctx.lineTo(x,y+h);ctx.lineTo(x+c,y+h);ctx.moveTo(x+w-c,y+h);ctx.lineTo(x+w,y+h);ctx.lineTo(x+w,y+h-c);ctx.stroke();
        const cx=r.x+r.width/2,cy=r.y+r.height/2;
        ctx.fillStyle=active?"#ffe2a4":"#ecdbb8c4";ctx.fillRect(cx-10,cy-1,20,2);ctx.fillRect(cx-1,cy-10,2,20);
        ctx.font='600 16px "Cormorant Garamond"';ctx.textAlign="center";ctx.fillText(["I","II","III","IV"][lane],cx,cy+33);
      }
    }
    ctx.restore();const target=this.inkTexture.getContext();target.clearRect(0,0,this.inkCanvas.width,this.inkCanvas.height);target.drawImage(this.inkCanvas,0,0);this.inkTexture.update(true);
  }
  /** Rules are already committed. Animate the PREVIOUS displayed leaves, then
   * Hud renders event.frame. Cancellation cannot spend resources or replay a hit. */
  async animate(event:GameEvent):Promise<void> {
    const {type:kind,uid}=event;if(uid===undefined || !["strike","move","sacrifice","death","summon"].includes(kind))return;
    const generation=this.generation,leaf=this.leaves.get(uid);
    const other=event.side==="player"?"enemy":"player",targetLane=event.targetLane??event.lane??0;
    const target=kind==="strike" && !event.direct?[...this.leaves.values()].find(l=>l.row===other && l.lane===targetLane)??(event.side==="player"?[...this.leaves.values()].find(l=>l.row==="queue" && l.lane===targetLane):undefined):undefined;
    if(!leaf && !target)return;
    await Promise.all([leaf?.print.loaded,target?.print.loaded]);if(generation!==this.generation || leaf?.mesh.isDisposed() || target?.mesh.isDisposed())return;
    const active=[...new Set([leaf,target].filter((l):l is Leaf=>!!l))];active.forEach(l=>l.animating=true);
    const start=leaf?.mesh.position.clone(),rotation=leaf?.mesh.rotation.clone(),targetStart=target?.mesh.position.clone(),targetRotation=target?.mesh.rotation.clone();
    const retained=kind==="sacrifice" && [...event.frame.playerBoard,...event.frame.enemyBoard].some(u=>u?.uid===uid);
    const removal=(kind==="death" || kind==="sacrifice") && !retained;
    const destination=kind==="strike"?other:event.side??"enemy",r=laneRect(destination,targetLane);
    const to=kind==="strike" && target?target.mesh.position.clone():new Vector3(...boardPoint(r.x+r.width/2,r.y+r.height/2,.014));
    const from=laneRect(event.side??"enemy",event.lane??0);
    const origin=start??new Vector3(...boardPoint(from.x+from.width/2,from.y+from.height/2,.014));
    const delta=to.subtract(origin);delta.y=0;
    const tag=`table-card:${uid}`;this.motionTags.add(tag);let contact=false,burst=0;
    this.scene.metadata={...this.scene.metadata,boardMotion:{kind,uid,retained,progress:0}};
    try{
      await this.tweens.add(kind==="strike"?540:removal?780:retained?440:440,p=>{
        const mesh=leaf?.mesh,fx=leaf?.fx;
        if(kind==="strike"){
          const pose=strikePose(p,leaf?.airborne,!(event.amount??0));
          if(mesh && start && rotation){mesh.position.copyFrom(start.add(delta.scale(pose.travel)));mesh.position.y+=pose.lift;mesh.rotation.x=rotation.x+pose.tilt*(event.side==="player"?1:-1);}
          if(p>=.44 && !contact){contact=true;this.impact(event.amount ? .42 : .12);this.embers.burst(targetStart??to,event.amount?"hit":"block");}
          if(target && targetStart && targetRotation){
            const recoil=p<.44?0:Math.sin(Math.min(1,(p-.44)/.56)*Math.PI)*Math.exp(-(p-.44)*3);
            const direction=delta.lengthSquared()>.001?delta.normalizeToNew():new Vector3(0,0,event.side==="player"?-1:1);
            target.mesh.position.copyFrom(targetStart.add(direction.scale(recoil*.13)));target.mesh.rotation.x=targetRotation.x-recoil*.12;target.fx.flash=p>=.44?pose.impact*(event.amount ? .8 : .35):0;
          }
        }else if(leaf && mesh && start && rotation && fx){
          if(removal){
            fx.burn=p;mesh.position.y=start.y+Math.sin(p*Math.PI)*.055;mesh.rotation.x=rotation.x+Math.sin(p*Math.PI)*.045;
            for(;burst<3 && p>=[.14,.40,.67][burst];burst++){
              mesh.computeWorldMatrix(true);const edge=Vector3.TransformCoordinates(new Vector3((burst-1)*leaf.width*.20,0,leaf.depth*(.5-p)),mesh.getWorldMatrix());this.embers.burst(edge,"burn");
            }
          }else if(retained){mesh.position.y=start.y+Math.sin(p*Math.PI)*.06;fx.offer=Math.sin(p*Math.PI)*.95;}
          else {const k=smoothStep(p);mesh.position.copyFrom(start.add(delta.scale(k)));mesh.position.y+=Math.sin(p*Math.PI)*.13;}
        }
        this.scene.metadata.boardMotion={kind,uid,retained,progress:p,burning:removal,impact:contact};
      },{tag,ease:t=>t});
    }finally{
      this.motionTags.delete(tag);
      const cancelled=generation!==this.generation;
      for(const l of active)if(!l.mesh.isDisposed()){
        l.animating=false;l.fx.flash=0;l.fx.offer=0;
        if(!removal || l!==leaf || cancelled)l.fx.reset();this.rest(l);
      }
      const history=this.scene.metadata?.cardEffects??[];history.push({kind,uid,retained,burn:removal,airborne:leaf?.airborne??false,contact,cancelled});
      this.scene.metadata={...this.scene.metadata,boardMotion:null,cardEffects:history.slice(-48)};
    }
  }
  clearMotion():void {
    this.generation++;for(const tag of this.motionTags)this.tweens.cancelTag(tag);this.motionTags.clear();this.embers.clear();
    for(const l of this.leaves.values()){l.animating=false;l.fx.reset();this.rest(l);}
  }
  private destroy(leaf:Leaf):void {leaf.mesh.dispose();leaf.material.dispose();leaf.print.dispose();leaf.shadow.dispose();leaf.shadowMaterial.dispose();}
  setVisible(uid:number,visible:boolean):void {const l=this.leaves.get(uid);if(l){l.hidden=!visible;l.mesh.isVisible=visible && l.ready;l.shadow.isVisible=visible && l.ready;}}
  get ready():boolean {return [...this.leaves.values()].every(l=>l.ready);}
  dispose():void {
    this.clearMotion();this.embers.dispose();this.ink.dispose();this.inkMaterial.dispose();this.inkTexture.dispose();this.shadowTexture.dispose();
    for(const l of this.leaves.values())this.destroy(l);this.leaves.clear();
  }
}
