import type { Scene } from "@babylonjs/core/scene";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { DrawPile } from "../game/types";
import { boardPoint, laneRect } from "./tableLayout";
import type { TableHand } from "./TableHand";
import type { TweenManager } from "./tween";

export interface CardPose { position: Vector3; rotation: Quaternion; scale: Vector3 }
interface Flight { root:TransformNode; tag:string; finish:()=>void; uid:number }
const smooth=(t:number)=>{const k=Math.max(0,Math.min(1,t));return k*k*(3-2*k);};
/** Physical stock, not projective DOM ghosts. Source, arc and contact are in
 * world metres. The draw destination follows the camera-local hand each frame,
 * so a glance never detaches the dealt card from the fan. */
export class TableCardMotion {
  private active=new Set<Flight>();
  private generation=0;
  constructor(private scene:Scene,private tweens:TweenManager,private hand:TableHand,private pile:(id:DrawPile)=>CardPose,private landed:()=>void,private speed:()=>number=()=>1) {
    scene.setRenderingOrder(3,(a,b)=>a.getMesh().alphaIndex-b.getMesh().alphaIndex);
  }
  private pose(uid:number):CardPose|null {
    const card=this.hand.flightCard(uid);if(!card)return null;
    const position=Vector3.Zero(),rotation=Quaternion.Identity(),scale=Vector3.One();card.world.decompose(scale,rotation,position);return{position,rotation,scale};
  }
  async deal(uid:number,pile:DrawPile,index:number):Promise<void> {
    const generation=this.generation;await this.hand.whenReady(uid);if(generation!==this.generation)return;
    const target=this.pose(uid);if(!target)return;const source=this.pile(pile);
    await this.fly(uid,"deal",source,()=>this.pose(uid)??target,760,index*105,true);
  }
  async play(uid:number,lane:number):Promise<void> {
    const generation=this.generation;await this.hand.whenReady(uid);if(generation!==this.generation)return;
    const source=this.pose(uid);if(!source)return;const r=laneRect("player",lane),position=new Vector3(...boardPoint(r.x+r.width/2,r.y+r.height/2,.014));
    const target={position,rotation:Quaternion.FromEulerAngles(Math.PI/2,0,Math.PI),scale:Vector3.One().scale(r.width/760*4.8)};
    await this.fly(uid,"play",source,()=>target,580,0,false);
  }
  private async fly(uid:number,kind:"deal"|"play",source:CardPose,target:()=>CardPose,duration:number,delay:number,flip:boolean):Promise<void> {
    const card=this.hand.flightCard(uid);if(!card)return;
    const root=new TransformNode(`Physical ${kind}:${uid}`,this.scene),stockRoot=new TransformNode(`Independent stock flip:${uid}`,this.scene);stockRoot.parent=root;
    const face=CreatePlane(`Flying face:${uid}`,{width:1,height:1.5},this.scene);face.parent=stockRoot;face.material=card.front;face.isPickable=false;face.alphaIndex=2;
    const paper=CreateBox(`Flying thickness:${uid}`,{width:.998,height:1.498,depth:.007},this.scene);paper.parent=stockRoot;paper.position.z=.004;paper.material=card.edge;paper.isPickable=false;paper.alphaIndex=0;
    const back=CreatePlane(`Flying reverse:${uid}`,{width:1,height:1.5},this.scene);back.parent=stockRoot;back.position.z=.008;back.rotation.y=Math.PI;back.material=card.back;back.isPickable=false;back.alphaIndex=1;
    face.metadata={originalCard:true};back.metadata={originalCard:true};
    const pieces=[paper,back,face];pieces.forEach(m=>m.renderingGroupId=3);
    const unlight=this.hand.lightFlight(face),tag=`physical-card:${uid}`;
    root.metadata={physicalCardFlight:true,uid,kind,from:source.position.asArray(),to:target().position.asArray(),flip};
    root.rotationQuaternion=source.rotation.clone();root.position.copyFrom(source.position);root.scaling.copyFrom(source.scale);
    if(flip)stockRoot.rotation.y=Math.PI;
    this.hand.setVisible(uid,false);
    let finished=false;const version=this.generation;let lastDestination=target();
    const flight:Flight={root,tag,uid,finish:()=>{if(finished)return;finished=true;unlight();root.dispose();this.hand.setVisible(uid,true);}};this.active.add(flight);
    let contact=false;
    try{
      await this.tweens.add(duration/this.speed(),p=>{
        const destination=target();lastDestination=destination;root.metadata.progress=p;const progress=kind==="play"?smooth(p/.80):1-Math.pow(1-p,3);
        root.position.copyFrom(Vector3.Lerp(source.position,destination.position,progress));
        const arc=kind==="play"?Math.sin(Math.min(1,p/.8)*Math.PI)*.58:Math.sin(progress*Math.PI)*.40;
        root.position.y+=arc;
        if(kind==="play" && p>.8){const k=(p-.8)/.2;root.position.y+=Math.sin(k*Math.PI)*.038*Math.exp(-k*2);}
        root.rotationQuaternion!.copyFrom(Quaternion.Slerp(source.rotation,destination.rotation,progress));
        root.scaling.copyFrom(Vector3.Lerp(source.scale,destination.scale,progress));
        if(flip)stockRoot.rotation.y=Math.PI*(1-smooth((p-.13)/.67));
        if(kind==="play" && p>=.8 && !contact){contact=true;pieces.forEach(m=>m.renderingGroupId=1);this.landed();}
      },{tag,delay:delay/this.speed(),ease:t=>t});
    }finally{
      this.active.delete(flight);flight.finish();
      const records=this.scene.metadata?.cardMotion??[];records.push({kind,uid,from:source.position.asArray(),to:lastDestination.position.asArray(),flip,contact,cancelled:version!==this.generation});
      this.scene.metadata={...this.scene.metadata,cardMotion:records.slice(-32)};
    }
  }
  clear():void {this.generation++;for(const f of this.active){this.tweens.cancelTag(f.tag);f.finish();}this.active.clear();}
  dispose():void {this.clear();}
}
