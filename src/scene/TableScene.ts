import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Matrix, Vector3, Vector2, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Layer } from "@babylonjs/core/Layers/layer";
import "@babylonjs/core/Culling/ray";
import type { BoardFrame, DrawPile, EnemyDef, GameEvent } from "../game/types";
import { TweenManager, easeOutCubic, easeInOut } from "./tween";
import { CHAMBER_URL, CARD_BACK_URL } from "./textures";
import { RitualChamber, material } from "./RitualChamber";
import { TableEntrance, entrancePose, advanceEntranceClock } from "./TableEntrance";
import { originalCardColour } from "./cardColour";
import { TableFurniture } from "./TableFurniture";
import {TableResources,RESOURCE_AREAS} from "./TableResources";
import { BOARD_CORNERS, PILE_POSITIONS, PILE_ANGLES, PILE_TOP, PILE_SIZE, SCALE_PLAQUE, BELL_AREA, CANDLE_POSITIONS, tableCameraPose, type CameraPose, type TableView, type TableProjection } from "./tableLayout";
import type { Quad } from "../ui/projective";
import { readPreferences, type Preferences } from "../preferences";
import { TableHand, type HandCardState } from "./TableHand";
import { TableBoard } from "./TableBoard";
import type { AuntExpression } from "./AuntPortrait";
import { TableCardMotion, type CardPose } from "./TableCardMotion";

export interface TableCallbacks {
  onEnemyPicked: () => void;
  onEnemyHover: (hover: boolean) => void;
  onProjected?: (projection: TableProjection) => void;
}
type EnemyAnimation = "spawn" | "idle" | "hit" | "attack" | "block" | "death";

/** One physical table. The deterministic rules know nothing about cameras,
 * particles, foil, pointer parallax or the duration of a dealt card's flight. */
export class TableScene {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly tweens = new TweenManager();
  private camera: FreeCamera;
  private projection = Matrix.Identity();
  private aim = new Vector3();
  private hand: TableHand;
  private board: TableBoard;
  private cardMotion: TableCardMotion;
  private view: TableView = "seated";
  private viewWeights: Record<TableView, number> = { seated: 1, field: 0, queue: 0, decks: 0, balance: 0 };
  private busy = false;
  private drawPending = false;
  private drawViewShown = false;
  private edgeCandidate: TableView | null = null;
  private edgeTimer: number | undefined;
  private returnView: TableView = "seated";
  private chamber: RitualChamber;
  private furniture: TableFurniture;
  private resources:TableResources;
  private background: Layer;
  private backgroundOffset = new Vector2();
  private prefs = readPreferences();
  private observer: ResizeObserver;
  private abort = new AbortController();
  private textureCache = new Map<string, Texture>();
  private enemyRoot: TransformNode | null = null;
  private enemyMat: StandardMaterial | null = null;
  private enemyMaterials: StandardMaterial[] = [];
  private eyeLids: TransformNode | null = null;
  private enemyHovered = false;
  private enemyAnimation: EnemyAnimation = "idle";
  private enemyProgress = 1;
  private piles: Record<DrawPile, TransformNode>;
  private pileCounts = { main: -1, side: -1 };
  private placement = false;
  private placementMix = 0;
  private cameraTransition: Promise<void> = Promise.resolve();
  private time = 0;
  private entrance:TableEntrance|null=null;
  private entranceTime=0;
  private entranceLast=0;
  private entranceRunning=false;
  private entranceDone:(()=>void)|null=null;
  private entranceHud:((amount:number)=>void)|null=null;

  private pointer = new Vector2();
  private shake = 0;
  private disposed = false;
  private running = false;
  private presentationPaused=false;
  private visibilityHandler = (): void => {
    this.entranceLast=performance.now();
    if (document.hidden) this.engine.stopRenderLoop();
    else if (this.running && !this.disposed && !this.presentationPaused) this.engine.runRenderLoop(this.render);
  };

  static create(canvas: HTMLCanvasElement, callbacks: TableCallbacks, atHome = true): TableScene { return new TableScene(canvas, callbacks, atHome); }
  constructor(private canvas: HTMLCanvasElement, private cb: TableCallbacks, private atHome = true) {
    this.engine = new Engine(canvas, true, { antialias: true, stencil: true, powerPreference: "high-performance", preserveDrawingBuffer: false });
    this.engine.setHardwareScalingLevel(this.hardwareScale());
    this.scene = new Scene(this.engine);
    this.scene.skipPointerMovePicking = true; this.scene.skipPointerDownPicking = true; this.scene.skipPointerUpPicking = true;
    this.scene.clearColor = new Color4(.018,.025,.021,1);
    this.scene.ambientColor = new Color3(.15,.15,.12);
    this.scene.imageProcessingConfiguration.toneMappingEnabled = true;
    this.scene.imageProcessingConfiguration.toneMappingType = 1;
    this.scene.imageProcessingConfiguration.exposure = 1.18;
    this.scene.imageProcessingConfiguration.contrast = 1.12;
    this.camera = new FreeCamera("Reader's seated eye — the table never moves", new Vector3(0,3.2,5.5), this.scene);
    this.camera.minZ=.08; this.camera.maxZ=60; this.camera.fov=.66;
    this.background = new Layer("Vault beyond the candlelight", CHAMBER_URL, this.scene, true, new Color4(0,0,0,1));
    this.background.texture!.wrapU=Texture.CLAMP_ADDRESSMODE; this.background.texture!.wrapV=Texture.CLAMP_ADDRESSMODE;
    this.chamber = new RitualChamber(this.scene, this.prefs.quality === "balanced",this.atHome);
    this.furniture = new TableFurniture(this.scene, this.chamber);
    this.resources=new TableResources(this.scene,this.chamber);
    this.scene.setRenderingAutoClearDepthStencil(1,false,false,false);
    this.board = new TableBoard(this.scene,this.tweens,strength=>{this.shake=Math.max(this.shake,.025*strength);},()=>this.prefs.cardSpeed);
    this.piles={main:this.buildPile("main"),side:this.buildPile("side")};
    this.hand = new TableHand(this.scene, this.camera);
    this.cardMotion = new TableCardMotion(this.scene,this.tweens,this.hand,pile=>this.pilePose(pile),()=>this.cardLanded(),()=>this.prefs.cardSpeed);
    this.bindPointer();
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(canvas);
    const signal=this.abort.signal;
    document.addEventListener("visibilitychange",this.visibilityHandler,{signal});
    window.addEventListener("lacurada:preferences",((event:CustomEvent<Preferences>)=>{
      const changed=this.prefs.quality!==event.detail.quality,reducedNow=!this.prefs.reducedMotion && event.detail.reducedMotion;
      this.prefs=event.detail;
      if(reducedNow){this.clearCardMotion();this.setView(this.view,true);}
      if(changed){this.engine.setHardwareScalingLevel(this.hardwareScale());this.chamber.setQuality(this.prefs.quality==="balanced");this.resize();}
    }) as EventListener,{signal});
    this.engine.onContextLostObservable.add(()=>document.body.classList.add("context-lost"));
    this.engine.onContextRestoredObservable.add(()=>document.body.classList.remove("context-lost"));
    this.canvas.dataset.view="seated"; this.resize();
  }
  private hardwareScale():number { return 1/Math.min(this.prefs.quality==="balanced"?1:1.6,window.devicePixelRatio||1); }
  private render=():void=>{
    if(this.disposed)return;
    const frameTime=this.engine.getDeltaTime(),dt=Math.min(frameTime,100);this.time+=dt/1000;
    // Do not skip almost an entire wind-up/burn after one stalled GPU frame.
    // All physical stock advances on the same bounded scene time as the hand.
    this.tweens.update(dt);
    this.chamber.update(this.time,this.prefs.reducedMotion); this.furniture.update(dt/1000,this.prefs.reducedMotion);this.resources.update(dt/1000,this.prefs.reducedMotion);this.updateEnemy(dt/1000);
    this.updateCamera();this.hand.update(dt/1000*this.prefs.cardSpeed,this.canvas.clientWidth,this.canvas.clientHeight,this.handLowering(),this.prefs.reducedMotion);this.shake*=Math.exp(-dt/65);
    this.board.updateVisuals(this.time,this.prefs.reducedMotion);
    this.chamber.contactAO.papers=[...this.board.contacts(),...(["main","side"] as const).filter(id=>this.pileCounts[id]>0).map(id=>({x:PILE_POSITIONS[id][0],z:PILE_POSITIONS[id][2],width:PILE_SIZE.width,depth:PILE_SIZE.depth,angle:PILE_ANGLES[id],height:.025,strength:.54}))];
    this.chamber.contactAO.rounds=[...Object.values(CANDLE_POSITIONS).map(([x,,z])=>({x,z,radius:.29,strength:.58})),...this.resources.contacts()];
    if(this.entrance){
      // Visible-time reveal with presented stage boundaries, not physics time.
      const now=performance.now(),duration=this.prefs.reducedMotion?3600:5200;
      if(this.entranceRunning && !document.hidden)this.entranceTime=advanceEntranceClock(this.entranceTime,now-this.entranceLast,duration);
      this.entranceLast=now;
      const progress=Math.min(1,this.entranceTime/duration);
      this.entrance.apply(progress);this.entranceHud?.(entrancePose(progress).hud);
      if(progress>=1){this.entrance.finish();this.entrance=null;this.entranceRunning=false;this.entranceDone?.();this.entranceDone=null;this.entranceHud=null;}
    }
    this.scene.render();this.projectTable();if(this.viewWeights[this.view]>.99999)this.canvas.dataset.viewReady=this.view;
  };
  /** Prepared under the opaque front door, after the real textures/shaders load. */
  prepareEntrance():void {
    this.entrance?.finish();this.entranceDone?.();this.entranceDone=null;
    this.entranceTime=0;this.entranceRunning=false;
    this.entrance=new TableEntrance(this.scene,this.background,(player,enemy)=>this.furniture.setIgnition(player,enemy));
  }
  revealEntrance(onReveal:(amount:number)=>void):Promise<void> {
    if(!this.entrance){onReveal(1);return Promise.resolve();}
    this.entranceRunning=true;this.entranceLast=performance.now();this.entranceHud=onReveal;
    return new Promise(resolve=>{this.entranceDone=resolve;});
  }
  private handLowering(): number {
    // In a short landscape window the replacement control sits near the lower
    // edge of its lane. Keep both resting stock and raised stock below it.
    const fieldLower = this.canvas.clientHeight < 470 ? .62 : .18;
    return (this.viewWeights.field + this.viewWeights.queue) * fieldLower + (this.viewWeights.decks + this.viewWeights.balance) * .14;
  }
  private updateCamera():void {
    const w=this.canvas.clientWidth,h=Math.max(1,this.canvas.clientHeight);
    const pose:CameraPose={position:[0,0,0],target:[0,0,0],fov:0};
    for(const view of ["seated","field","queue","decks","balance"] as const){
      const p=tableCameraPose(w,h,view),k=this.viewWeights[view];
      for(let i=0;i<3;i++){pose.position[i]+=p.position[i]*k;pose.target[i]+=p.target[i]*k;}pose.fov+=p.fov*k;
    }
    const shake=this.prefs.reducedMotion?0:this.shake;
    // Eye rotation only: a few millimetres of gaze, never an orbiting table.
    const parallax=this.prefs.reducedMotion || this.busy?0:.012;
    this.camera.position.set(pose.position[0]+Math.sin(this.time*93)*shake,pose.position[1]+Math.cos(this.time*113)*shake*.6,pose.position[2]);
    this.aim.copyFromFloats(pose.target[0]-this.pointer.x*parallax,pose.target[1]-this.pointer.y*parallax*.5,pose.target[2]);
    this.camera.setTarget(this.aim);this.camera.fov=pose.fov;
    Matrix.PerspectiveFovLHToRef(pose.fov,w/h,.08,60,this.projection);this.camera.freezeProjectionMatrix(this.projection);
    this.placementMix=this.viewWeights.field+this.viewWeights.queue;
    this.canvas.dataset.cameraBlend=this.placementMix.toFixed(3);
  }
  /** Both meshes and DOM stock use these very same four-corner projections. */
  private projectTable():void {
    if(!this.cb.onProjected)return;
    this.cb.onProjected({board:BOARD_CORNERS.map(p=>this.project(new Vector3(...p))) as Quad,piles:{main:this.pileQuad("main"),side:this.pileQuad("side")},scale:this.plaqueQuad(SCALE_PLAQUE),bell:this.furniture.getBellCorners().map(p=>this.project(p)) as Quad,resources:{bones:this.plaqueQuad(RESOURCE_AREAS.bones),ash:this.plaqueQuad(RESOURCE_AREAS.ash)},opponent:this.project(new Vector3(0,2.13,-5.7)),hand:this.hand.project(p=>this.project(p)),cards:this.board.project(p=>this.project(p)),view:this.view,boardReady:this.board.ready});
  }
  private plaqueQuad(p:{x:number;y:number;z:number;width:number;depth:number}):Quad {
    return [[p.x+p.width/2,p.y,p.z-p.depth/2],[p.x-p.width/2,p.y,p.z-p.depth/2],[p.x-p.width/2,p.y,p.z+p.depth/2],[p.x+p.width/2,p.y,p.z+p.depth/2]].map(c=>this.project(new Vector3(...c))) as Quad;
  }
  private pileQuad(pile:DrawPile):Quad {
    const root=this.piles[pile];root.computeWorldMatrix(true);
    return [[PILE_SIZE.width/2,PILE_TOP,-PILE_SIZE.depth/2],[-PILE_SIZE.width/2,PILE_TOP,-PILE_SIZE.depth/2],[-PILE_SIZE.width/2,PILE_TOP,PILE_SIZE.depth/2],[PILE_SIZE.width/2,PILE_TOP,PILE_SIZE.depth/2]].map(p=>this.project(Vector3.TransformCoordinates(new Vector3(...p),root.getWorldMatrix()))) as Quad;
  }
  setView(view:TableView,instant=false):void {
    if(view===this.view && !instant)return;
    window.clearTimeout(this.edgeTimer);this.edgeCandidate=null;
    this.view=view;this.canvas.dataset.view=view;this.canvas.dataset.viewReady="";document.body.dataset.tableView=view;
    const from={...this.viewWeights};
    const apply=(k:number)=>{for(const id of ["seated","field","queue","decks","balance"] as const)this.viewWeights[id]=from[id]+((id===view?1:0)-from[id])*k;};
    if(instant || this.prefs.reducedMotion){this.tweens.cancelTag("camera:lean");apply(1);this.cameraTransition=Promise.resolve();this.resize();return;}
    this.cameraTransition=this.tweens.add(view==="seated"?420:380,apply,{tag:"camera:lean",ease:easeOutCubic});
  }
  setPlacementMode(active:boolean):void {
    if(active===this.placement)return;this.placement=active;
    this.setView(active?"field":this.drawPending?"decks":"seated");
  }
  setInteraction(busy:boolean,drawPending:boolean):void {
    this.busy=busy;this.drawPending=drawPending;if(busy){window.clearTimeout(this.edgeTimer);this.edgeCandidate=null;}
    if(!busy && drawPending && !this.drawViewShown){this.drawViewShown=true;this.setView("decks");}
    else if(!busy && !drawPending && this.drawViewShown){this.drawViewShown=false;if(this.view==="decks" && !this.placement)this.setView("seated");}
  }
  dealCard(uid:number,pile:DrawPile,index:number):Promise<void> {return this.prefs.reducedMotion?Promise.resolve():this.cardMotion.deal(uid,pile,index);}
  playHeldCard(uid:number,lane:number):Promise<void> {return this.prefs.reducedMotion?Promise.resolve():this.cardMotion.play(uid,lane);}
  animateBoardEvent(event:GameEvent):Promise<void> {return this.prefs.reducedMotion?Promise.resolve():this.board.animate(event);}
  clearCardMotion():void {this.cardMotion.clear();this.board.clearMotion();}
  private pilePose(pile:DrawPile):CardPose {const root=this.piles[pile];root.computeWorldMatrix(true);return{position:Vector3.TransformCoordinates(new Vector3(0,PILE_TOP+.006,0),root.getWorldMatrix()),rotation:Quaternion.FromEulerAngles(Math.PI/2,root.rotation.y,Math.PI),scale:Vector3.One().scale(PILE_SIZE.width)};}
  setBoard(frame:BoardFrame,selected:number|null=null,sacrifices:readonly number[]=[],valid:readonly number[]=[],bloodPrice=0):void {this.board.update(frame,selected,sacrifices,valid,bloodPrice);}
  setBoardCardVisible(uid:number,visible:boolean):void {this.board.setVisible(uid,visible);}
  setHand(cards:readonly HandCardState[]):void {
    this.hand.sync(cards);this.hand.update(0,this.canvas.clientWidth,this.canvas.clientHeight,this.handLowering(),this.prefs.reducedMotion);
    this.scene.setTransformMatrix(this.camera.getViewMatrix(true),this.camera.getProjectionMatrix(true));this.projectTable();
  }
  setHandHover(uid:number|null,x=0,y=0):void {this.hand.setHover(uid,x,y);}
  setHandCardVisible(uid:number,visible:boolean):void {this.hand.setVisible(uid,visible);}
  cardLanded():void {if(!this.prefs.reducedMotion){this.shake=.024;this.canvas.dataset.landings=String(Number(this.canvas.dataset.landings??0)+1);}}
  whenViewSettled():Promise<void> { return this.cameraTransition; }
  run():void { this.running=true;if(!this.presentationPaused)this.engine.runRenderLoop(this.render); }
  /** Static title/settings do not need a hidden full-frame 3D renderer. */
  pausePresentation(paused:boolean):void {
    this.presentationPaused=paused;this.entranceLast=performance.now();
    if(paused)this.engine.stopRenderLoop();
    else if(this.running && !this.disposed && !document.hidden)this.engine.runRenderLoop(this.render);
  }
  resize():void {
    if(this.disposed)return;this.engine.resize();this.updateCamera();this.hand.update(0,this.canvas.clientWidth,this.canvas.clientHeight,this.handLowering(),this.prefs.reducedMotion,true);
    // ResizeObserver can run between slow software-GL frames. Force BOTH view
    // and projection now so a resized hit target never uses yesterday's view.
    this.scene.setTransformMatrix(this.camera.getViewMatrix(true),this.camera.getProjectionMatrix(true));this.projectTable();
    const aspect=this.canvas.clientWidth/Math.max(1,this.canvas.clientHeight),texture=this.background.texture;
    if(texture instanceof Texture){texture.uScale=Math.min(1,aspect/(16/9));texture.vScale=Math.min(1,(16/9)/aspect);this.backgroundOffset.set((1-texture.uScale)/2,(1-texture.vScale)/2);texture.uOffset=this.backgroundOffset.x;texture.vOffset=this.backgroundOffset.y;}
  }
  setDepth(place:string,depth:string,boss:boolean):void {
    this.canvas.setAttribute("aria-label",this.atHome?"В гостях у тёти. Деревянный стол, две свечи жизни, колоды справа и колокол на цепочке слева.":`Деревянный стол. Глубина ${depth}, ${place}. ${boss?"За столом Король Желчи.":"Противник сидит по ту сторону свечей."} Выбор карты приближает поле. Взгляд вверх открывает очередь, вправо — две колоды.`);
    this.pointer.set(0,0);this.placement=false;this.setView("seated",true);
  }
  private cachedTexture(url:string):Texture {
    let texture=this.textureCache.get(url);if(!texture){texture=new Texture(url,this.scene);texture.anisotropicFilteringLevel=8;this.textureCache.set(url,texture);}return texture;
  }
  private buildPile(pile:DrawPile):TransformNode {
    const root=new TransformNode(pile==="main"?"Main deck stack":"Ember side deck stack",this.scene);root.position.copyFromFloats(PILE_POSITIONS[pile][0],PILE_POSITIONS[pile][1],PILE_POSITIONS[pile][2]);root.rotation.y=PILE_ANGLES[pile];
    const paper=material(this.scene,`${pile}: layered paper edges`,pile==="main"?"#554f3b":"#63543c",.12);
    const back=material(this.scene,`${pile}: printed card back`,pile==="main"?"#d3c49d":"#bf9e69",.22);back.diffuseTexture=this.cachedTexture(CARD_BACK_URL);back.backFaceCulling=false;originalCardColour(back);
    for(let i=0;i<5;i++){
      const card=CreateBox(`${pile}: stacked leaf ${i+1}`,{width:PILE_SIZE.width,height:.009,depth:PILE_SIZE.depth},this.scene);card.parent=root;card.position.y=i*.011;card.rotation.y=(i-2)*.008;card.material=paper;card.isPickable=false;
      if(i===4){const top=CreatePlane(`${pile}: top card back`,{width:PILE_SIZE.width-.02,height:PILE_SIZE.depth-.02},this.scene);top.parent=card;top.position.y=.005;top.rotation.x=Math.PI/2;top.rotation.z=Math.PI;top.material=back;top.isPickable=false;top.metadata={originalCard:true};}
    }
    return root;
  }
  setPiles(main:number,side:number):void {
    if(this.pileCounts.main===main && this.pileCounts.side===side)return;
    this.pileCounts={main,side};
    for(const [id,count] of [["main",main],["side",side]] as const){this.piles[id].setEnabled(count>0);this.piles[id].scaling.y=Math.max(.65,Math.min(2.1,count/5));}
    this.projectTable(); // A dealt card leaves the CURRENT height, not the previous frame's stack.
  }
  projectPile(pile:DrawPile):{x:number;y:number;width:number} {
    const q=this.pileQuad(pile);return {x:q.reduce((n,p)=>n+p.x,0)/4,y:q.reduce((n,p)=>n+p.y,0)/4,width:Math.hypot(q[1].x-q[0].x,q[1].y-q[0].y)};
  }
  pulsePile(pile:DrawPile):void {
    if(this.prefs.reducedMotion)return;const root=this.piles[pile],angle=PILE_ANGLES[pile];
    void this.tweens.add(310,k=>{root.rotation.y=angle+Math.sin(k*Math.PI)*.06;},{tag:`pile:${pile}`,ease:easeOutCubic});
  }
  setAuntExpression(expression:AuntExpression):void {if(this.atHome)this.chamber.setAuntExpression(expression);}
  setScale(value:number):void { this.furniture.setScale(value); }
  setResources(bones:number,ash:number):void {this.resources.setAmounts(bones,ash);}
  ringBell():void { this.furniture.ring(); }
  hideDefeatedEnemy():void { this.enemyRoot?.setEnabled(false); }

  async spawnEnemy(def:EnemyDef):Promise<void> {
    this.disposeEnemy();
    if(this.atHome){
      const root=new TransformNode("Aunt — seated in the illustrated sitting room",this.scene);this.enemyRoot=root;
      const hit=CreatePlane("Aunt across the table",{width:1,height:1.4},this.scene);hit.parent=root;hit.position.set(0,1.7,-4.65);hit.rotation.y=Math.PI;hit.visibility=0;hit.metadata={enemy:true,aunt:true};
      return;
    }
    // Deliberately a seated shadow / eyes placeholder, NOT a standing enemy
    // illustration pretending to sit. Full original plates stay in the bestiary.
    const root=new TransformNode(`Seated presence — ${def.title}`,this.scene);root.position.set(0,-.05,-5.7);this.enemyRoot=root;
    const shadow=material(this.scene,"Opponent silhouette — placeholder","#0b100d",.02),chair=material(this.scene,"Opponent's chair","#171d15",.03);
    shadow.disableLighting=true;shadow.emissiveColor.set(.006,.009,.006);chair.disableLighting=true;chair.emissiveColor.set(.009,.012,.008);
    const eyes=material(this.scene,"Eyes beyond the candles",def.boss?"#d7aa65":"#b8cf9b",.8);eyes.disableLighting=true;
    const pupil=material(this.scene,"Dark pupils","#030603",0);pupil.disableLighting=true;
    this.enemyMat=eyes;this.enemyMaterials=[shadow,chair,eyes,pupil];
    const head=CreateSphere("Opponent silhouette — target",{diameter:.94,segments:18},this.scene);head.parent=root;head.position.set(0,1.98,0);head.scaling.set(1,1.27,.86);head.material=shadow;head.metadata={enemy:true,placeholder:true};
    const shoulders=CreateSphere("Seated shoulders",{diameter:1,segments:16},this.scene);shoulders.parent=root;shoulders.position.set(0,1.06,-.06);shoulders.scaling.set(2.0,1.13,.85);shoulders.material=shadow;shoulders.metadata={enemy:true,placeholder:true};
    const back=CreateBox("Dark high chair",{width:1.7,height:2.35,depth:.16},this.scene);back.parent=root;back.position.set(0,1.17,-.35);back.material=chair;back.isPickable=false;
    for(const x of [-.86,.86]){const post=CreateBox("Chair's carved post",{width:.09,height:2.65,depth:.12},this.scene);post.parent=root;post.position.set(x,1.31,-.35);post.material=chair;post.isPickable=false;}
    const eyeRoot=new TransformNode("The opponent's eyes",this.scene);eyeRoot.parent=root;eyeRoot.position.set(0,2.18,.35);this.eyeLids=eyeRoot;
    for(const sign of [-1,1]){
      const eye=CreateSphere("Watchful eye",{diameter:.145,segments:16},this.scene);eye.parent=eyeRoot;eye.position.x=sign*.205;eye.scaling.set(1.20,.47,.32);eye.material=eyes;eye.isPickable=false;this.chamber.glow.addIncludedOnlyMesh(eye);
      const iris=CreateSphere("Vertical pupil",{diameter:.055,segments:10},this.scene);iris.parent=eyeRoot;iris.position.set(sign*.205,.0,.025);iris.scaling.set(.42,1.0,.25);iris.material=pupil;iris.isPickable=false;
    }
    await this.animateEnemy("spawn",540);
  }
  private animateEnemy(animation:EnemyAnimation,duration:number):Promise<void> {
    const root=this.enemyRoot;this.enemyAnimation=animation;this.enemyProgress=0;
    return this.tweens.add(this.prefs.reducedMotion?1:duration,k=>{if(root!==this.enemyRoot)return;this.enemyProgress=k;if(k===1 && animation!=="death")this.enemyAnimation="idle";},{tag:"enemy:animation",ease:easeInOut});
  }
  private updateEnemy(_dt:number):void {
    if(this.atHome)return;const root=this.enemyRoot,mat=this.enemyMat;if(!root || !mat)return;
    const p=this.enemyProgress,motion=this.prefs.reducedMotion?0:1;
    let x=0,y=-.05+Math.sin(this.time*1.15)*.005*motion,z=-5.7,alpha=1;
    const flash=motion && this.enemyAnimation==="hit"?Math.sin(p*Math.PI):0;
    if(this.enemyAnimation==="spawn"){alpha*=p;y-=(1-p)*.10*motion;}
    if(this.enemyAnimation==="attack")z+=Math.sin(p*Math.PI)*.35*motion;
    if(this.enemyAnimation==="hit")x=Math.sin(p*18)*(1-p)*.035*motion;
    if(this.enemyAnimation==="death"){alpha*=1-p;y-=p*.18*motion;}
    root.position.set(x,y,z);root.rotation.y=0;
    for(const m of this.enemyMaterials)m.alpha=alpha;
    mat.emissiveColor.set(.46+flash*.5,.58+flash*.15,.34);
    if(this.eyeLids){const cycle=this.time%7.1,blink=this.prefs.reducedMotion?1:cycle<.13?.08+Math.abs(cycle-.065)/.065*.92:1;this.eyeLids.scaling.y=blink;this.eyeLids.position.x=this.enemyHovered?this.pointer.x*.045:0;}
  }
  setTargeting(_targeting:boolean):void { /* Creatures target lanes, never the seated opponent. */ }
  setEnemyHover(hover:boolean):void { this.enemyHovered=hover; }
  async enemyHitAnim(blocked:boolean):Promise<void> {
    if(!blocked){this.shake=.016;}await this.animateEnemy(blocked?"block":"hit",220);
  }
  enemyAttackAnim():Promise<void> { return this.animateEnemy("attack",400); }
  enemyBlockAnim():Promise<void> { return this.animateEnemy("block",260); }
  async enemyDeathAnim():Promise<void> { await this.animateEnemy("death",700); }
  playerHitAnim():void { this.shake=.06; }
  burst(position:Vector3,hex:string,count:number,power:number):void {
    if(this.prefs.reducedMotion || this.disposed)return;const color=Color3.FromHexString(hex),particles=new ParticleSystem("Ink and ash",count,this.scene);
    particles.particleTexture=this.chamber.dot.clone();particles.emitter=position;
    particles.color1=new Color4(color.r,color.g,color.b,.9);particles.color2=new Color4(color.r*.6,color.g*.6,color.b*.6,.6);particles.colorDead=new Color4(0,0,0,0);
    particles.minSize=.018;particles.maxSize=.065;particles.minLifeTime=.22;particles.maxLifeTime=.65;particles.direction1=new Vector3(-1,-.4,-.5);particles.direction2=new Vector3(1,1,.5);particles.minEmitPower=power*.5;particles.maxEmitPower=power;particles.gravity=new Vector3(0,-.3,0);particles.manualEmitCount=count;particles.targetStopDuration=.2;particles.disposeOnStop=true;particles.start();
  }
  projectEnemy():{x:number;y:number} { return this.project(new Vector3(0,2.13,-5.7)); }
  projectPlayer():{x:number;y:number} { return this.project(new Vector3(0,.034,1.2)); }
  private project(world:Vector3):{x:number;y:number} {
    const p=Vector3.TransformCoordinates(world,this.scene.getTransformMatrix()),r=this.canvas.getBoundingClientRect();return {x:r.left+(p.x*.5+.5)*r.width,y:r.top+(-p.y*.5+.5)*r.height};
  }
  private disposeEnemy():void {
    this.tweens.cancelTag("enemy:animation");this.enemyRoot?.dispose(false,false);for(const mat of this.enemyMaterials)mat.dispose();this.enemyMaterials=[];this.enemyRoot=null;this.eyeLids=null;this.enemyMat=null;this.enemyHovered=false;
  }
  private bindPointer():void {
    const signal=this.abort.signal;
    const pick=(x:number,y:number)=>this.scene.pick(x,y,mesh=>mesh.isEnabled() && !!mesh.metadata?.enemy);
    // Pointer look zones have hysteresis and a short dwell. Hovering a card,
    // moving across the centre, or opening a dialog never drags the scenery.
    window.addEventListener("pointermove",e=>{
      if(e.pointerType==="touch" || document.body.classList.contains("modal-open") || document.body.classList.contains("frontend-active"))return;
      const r=this.canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
      this.pointer.set(Math.max(-1,Math.min(1,x*2-1)),Math.max(-1,Math.min(1,y*2-1)));
      if(this.busy || y<.08 || y>.88 || (e.target as Element).closest(".masthead,.hand-panel,.colophon,.table-look,input,select,dialog")){window.clearTimeout(this.edgeTimer);this.edgeCandidate=null;return;}
      let next:TableView|null=null;
      if(this.view==="decks"){if(x<.36)next=this.placement?"field":this.returnView;}
      else if(this.view==="balance"){if(x>.64)next=this.placement?"field":this.returnView;}
      else if(x>.91 && y>.35){this.returnView=this.view;next="decks";}
      else if(x<.09 && y>.35){this.returnView=this.view;next="balance";}
      else if((this.view==="field" || this.view==="queue") && y<.24)next="queue";
      else if(this.view==="queue" && y>.69)next="field";
      if(next===null || next===this.view){this.edgeCandidate=null;window.clearTimeout(this.edgeTimer);return;}
      if(next!==this.edgeCandidate){this.edgeCandidate=next;window.clearTimeout(this.edgeTimer);this.edgeTimer=window.setTimeout(()=>{if(this.edgeCandidate===next && !this.busy && !document.body.classList.contains("modal-open"))this.setView(next!);this.edgeCandidate=null;},140);}
    },{signal,passive:true});
    this.canvas.addEventListener("pointermove",e=>{const r=this.canvas.getBoundingClientRect();this.cb.onEnemyHover(!!pick(e.clientX-r.left,e.clientY-r.top)?.pickedMesh?.metadata?.enemy);},{signal,passive:true});
    this.canvas.addEventListener("click",e=>{const r=this.canvas.getBoundingClientRect();if(pick(e.clientX-r.left,e.clientY-r.top)?.pickedMesh?.metadata?.enemy)this.cb.onEnemyPicked();},{signal});
    this.canvas.addEventListener("pointerleave",()=>this.cb.onEnemyHover(false),{signal});
    window.addEventListener("blur",()=>{this.pointer.set(0,0);this.edgeCandidate=null;window.clearTimeout(this.edgeTimer);},{signal});
  }
  dispose():void {
    if(this.disposed)return;this.disposed=true;this.running=false;this.entrance?.finish();this.entrance=null;this.entranceDone?.();this.entranceDone=null;this.entranceHud=null;window.clearTimeout(this.edgeTimer);this.abort.abort();this.observer.disconnect();this.tweens.clear();this.engine.stopRenderLoop();this.cardMotion.dispose();this.hand.dispose();this.board.dispose();this.resources.dispose();this.scene.dispose();this.engine.dispose();
  }
}
