import type { Scene } from "@babylonjs/core/scene";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TweenManager } from "./tween";
import type { BoardFrame, GameEvent } from "../game/types";
import { ALL_CARDS, cardDef } from "../game/cards";
import { attackValue } from "../game/sigils";
import { HeldCardTexture } from "./HeldCardTexture";
import { sacrificePrint } from "./sacrificePrint";
import { surface } from "./craftedGeometry";
import { textureFromCanvas } from "./RitualChamber";
import { boardPoint, laneRect, BOARD_SIZE } from "./tableLayout";
import { canvas } from "./textures";

interface Leaf { mesh: Mesh; material: StandardMaterial; print: HeldCardTexture; signature: string; printSignature: string; hidden: boolean; ready: boolean }
/** The table ink AND the played cards belong to the same depth buffer as the
 * wood and held hand. DOM controls above them carry no visible ink at all. */
export class TableBoard {
  private leaves = new Map<number, Leaf>();
  private ink: Mesh;
  private inkMaterial: StandardMaterial;
  private inkTexture;
  private inkCanvas;
  private inkContext;
  private inkSignature = "";
  private motionTags = new Set<string>();
  constructor(private scene: Scene, private tweens: TweenManager) {
    [this.inkCanvas, this.inkContext] = canvas(BOARD_SIZE.width * 2, BOARD_SIZE.height * 2);
    this.inkTexture = textureFromCanvas(scene, this.inkCanvas, "Worn straight table inlays");
    this.inkTexture.hasAlpha = true;
    this.inkMaterial = new StandardMaterial("Ink absorbed into walnut, not an overlay", scene);
    this.inkMaterial.diffuseTexture = this.inkTexture; this.inkMaterial.useAlphaFromDiffuseTexture = true;
    this.inkMaterial.disableLighting=true;this.inkMaterial.diffuseColor.set(0,0,0);this.inkMaterial.emissiveTexture=this.inkTexture;
    this.inkMaterial.specularColor.set(0,0,0);this.inkMaterial.emissiveColor.set(0,0,0);
    this.ink = this.plane("Twelve marks in the actual wood", 0, 0, BOARD_SIZE.width, BOARD_SIZE.height, -.020);
    this.ink.material = this.inkMaterial; this.ink.renderingGroupId = 0;
    this.update({ playerBoard: [null,null,null,null], enemyBoard: [null,null,null,null], queue: [null,null,null,null], bones: 0, scale: 0 });
  }
  private plane(name: string, x: number, y: number, w: number, h: number, above = 0): Mesh {
    const points = [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].flatMap(([a,b]) => boardPoint(a,b,above));
    return surface(name, this.scene, points, [0,1,2,0,2,3], [0,1,1,1,1,0,0,0]);
  }
  update(frame: BoardFrame, selected: number | null = null, sacrifices: readonly number[] = [], valid: readonly number[] = [], bloodPrice=0): void {
    const keep = new Set<number>();
    for (const side of ["queue", "enemy", "player"] as const) {
      const row = side === "queue" ? frame.queue : side === "enemy" ? frame.enemyBoard : frame.playerBoard;
      row.forEach((unit, lane) => {
        if (!unit) return; keep.add(unit.uid);
        const attack = side === "queue" ? cardDef(unit.defId).attack + unit.attackBonus : attackValue(unit, side, lane, frame, ALL_CARDS);
        const sacrifice=sacrificePrint(unit,side==="player" && selected!==null && bloodPrice>0,sacrifices.includes(unit.uid));
        const signature = `${unit.defId}:${side}:${lane}`,printSignature=JSON.stringify([attack,unit.health,sacrifice]);
        const printData={defId:unit.defId,attack,health:unit.health,index:-1,sacrifice};
        let leaf = this.leaves.get(unit.uid);
        if (leaf?.signature !== signature) {
          const previous=leaf;previous?.mesh.dispose();
          const rect = laneRect(side,lane), mesh = this.plane(`Table stock:${unit.uid}`,rect.x,rect.y,rect.width,rect.height,.014);
          const material = previous?.material??new StandardMaterial(`Matte table print:${unit.uid}`,this.scene);
          material.diffuseColor.set(1,1,1); material.emissiveColor.set(.16,.14,.11); material.specularColor.set(.035,.03,.02);material.specularPower=64;
          const print = previous?.print??new HeldCardTexture(this.scene,printData,()=>{const l=this.leaves.get(unit.uid);if(l)l.ready=true;},1);
          material.diffuseTexture=print.texture;mesh.material=material;
          const center=new Vector3(...boardPoint(rect.x+rect.width/2,rect.y+rect.height/2,.014));mesh.setPivotPoint(center);mesh.receiveShadows=true;mesh.renderingGroupId=1;mesh.metadata={boardFace:unit.uid};
          leaf={mesh,material,print,signature,printSignature:"",hidden:previous?.hidden??false,ready:previous?.ready??false};this.leaves.set(unit.uid,leaf);
        }
        if(leaf.printSignature!==printSignature){leaf.print.update(printData);leaf.printSignature=printSignature;}
        leaf.mesh.metadata={...leaf.mesh.metadata,sacrifice:sacrifice??null};
        leaf.material.diffuseColor.set(1,1,1);
      });
    }
    for(const[uid,leaf]of this.leaves)if(!keep.has(uid)){leaf.mesh.dispose();leaf.material.dispose();leaf.print.dispose();this.leaves.delete(uid);}
    this.updateInk(selected,sacrifices,valid);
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
  /** A lunge, a slide or an offered card stays in the world's depth buffer.
   * It can never appear through the held fan as a DOM ghost used to do. */
  async animate(event: GameEvent): Promise<void> {
    if(event.uid===undefined)return;
    const leaf=this.leaves.get(event.uid);if(!leaf)return;
    const kind=event.type;
    if(!["strike","move","sacrifice","death","summon"].includes(kind))return;
    await leaf.print.loaded;if(leaf.mesh.isDisposed())return;
    const mesh=leaf.mesh,mat=leaf.material,start=mesh.position.clone(),rotation=mesh.rotation.clone(),scale=mesh.scaling.clone(),color=mat.emissiveColor.clone();
    mesh.computeWorldMatrix(true);const center=mesh.getBoundingInfo().boundingBox.centerWorld.clone();
    const destination=kind==="strike"?(event.side==="player"?"enemy":"player"):event.side??"enemy";
    const r=laneRect(destination,event.targetLane??event.lane??0),to=new Vector3(...boardPoint(r.x+r.width/2,r.y+r.height/2,.014)).subtract(center);
    const retained=kind==="sacrifice" && event.frame.playerBoard.some(u=>u?.uid===event.uid);
    const removal=(kind==="death" || kind==="sacrifice") && !retained;
    const tag=`table-card:${event.uid}`;this.motionTags.add(tag);
    this.scene.metadata={...this.scene.metadata,boardMotion:{kind,uid:event.uid,retained,progress:0}};
    try{
      await this.tweens.add(kind==="strike"?250:retained?300:removal?390:340,p=>{
        const wave=Math.sin(p*Math.PI);
        if(kind==="strike"){
          mesh.position.copyFrom(start.add(to.scale(wave*.17)));mesh.position.y+=wave*.13;
        }else if(kind==="move" || kind==="summon"){
          mesh.position.copyFrom(start.add(to.scale(1-Math.pow(1-p,3))));mesh.position.y+=wave*.10;
        }else if(removal){
          mesh.position.y=start.y+Math.sin(p*Math.PI/2)*.20;mesh.rotation.x=rotation.x+p*.16;
          mesh.scaling.copyFrom(scale.scale(1-p*.08));mat.alpha=1-Math.pow(p,1.4);
          mat.emissiveColor.set(color.r+wave*.32,color.g*.8,color.b*.7);
        }else if(retained){
          mesh.position.y=start.y+wave*.045;mat.emissiveColor.set(color.r+wave*.22,color.g*.85,color.b*.7);
        }
        this.scene.metadata={...this.scene.metadata,boardMotion:{kind,uid:event.uid,retained,progress:p}};
      },{tag,ease:t=>t});
    }finally{
      this.motionTags.delete(tag);
      if(!mesh.isDisposed()){mesh.position.copyFrom(start);mesh.rotation.copyFrom(rotation);mesh.scaling.copyFrom(scale);mat.alpha=1;mat.emissiveColor.copyFrom(color);}
      const effects=this.scene.metadata?.cardEffects??[];effects.push({kind,uid:event.uid,retained});
      this.scene.metadata={...this.scene.metadata,boardMotion:null,cardEffects:effects.slice(-48)};
    }
  }
  clearMotion():void {for(const tag of this.motionTags)this.tweens.cancelTag(tag);this.motionTags.clear();}
  setVisible(uid: number, visible: boolean): void {const leaf=this.leaves.get(uid);if(leaf){leaf.hidden=!visible;leaf.mesh.isVisible=visible && leaf.ready;}}
  updateVisibility(): void {for(const leaf of this.leaves.values())leaf.mesh.isVisible=leaf.ready && !leaf.hidden;}
  get ready(): boolean {return [...this.leaves.values()].every(l=>l.ready);}
  dispose(): void {this.clearMotion();this.ink.dispose();this.inkMaterial.dispose();this.inkTexture.dispose();for(const leaf of this.leaves.values()){leaf.mesh.dispose();leaf.material.dispose();leaf.print.dispose();}this.leaves.clear();}
}
