import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Matrix, Vector3, Vector2 } from "@babylonjs/core/Maths/math.vector";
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
import type { DrawPile, EnemyDef } from "../game/types";
import { TweenManager, easeOutCubic, easeInOut } from "./tween";
import { CHAMBER_URL, CARD_BACK_URL } from "./textures";
import { RitualChamber, material } from "./RitualChamber";
import { PrintPostProcess } from "./PrintPostProcess";
import { TableFurniture } from "./TableFurniture";
import { BOARD_CORNERS, PILE_POSITIONS, PILE_ANGLES, PILE_SIZE, SCALE_PLAQUE, BELL_AREA, tableCameraFrame, type TableProjection } from "./tableLayout";
import type { Quad } from "../ui/projective";
import { readPreferences, type Preferences } from "../preferences";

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
  private aim = new Vector3(0,.714,0);
  private chamber: RitualChamber;
  private furniture: TableFurniture;
  private print: PrintPostProcess;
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
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private pointer = new Vector2();
  private shake = 0;
  private disposed = false;
  private running = false;
  private visibilityHandler = (): void => {
    if (document.hidden) this.engine.stopRenderLoop();
    else if (this.running && !this.disposed) this.engine.runRenderLoop(this.render);
  };

  static create(canvas: HTMLCanvasElement, callbacks: TableCallbacks): TableScene { return new TableScene(canvas, callbacks); }
  constructor(private canvas: HTMLCanvasElement, private cb: TableCallbacks) {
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
    this.camera = new FreeCamera("Reader's seated / overhead view", new Vector3(0,8,10), this.scene);
    this.camera.minZ=.08; this.camera.maxZ=60; this.camera.fov=.66;
    this.background = new Layer("Vault beyond the candlelight", CHAMBER_URL, this.scene, true, new Color4(.13,.17,.15,1));
    this.background.texture!.wrapU=Texture.CLAMP_ADDRESSMODE; this.background.texture!.wrapV=Texture.CLAMP_ADDRESSMODE;
    this.chamber = new RitualChamber(this.scene, this.prefs.quality === "balanced");
    this.furniture = new TableFurniture(this.scene);
    this.piles={main:this.buildPile("main"),side:this.buildPile("side")};
    this.print = new PrintPostProcess(this.camera, this.prefs);
    this.bindPointer();
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(canvas);
    const signal=this.abort.signal;
    document.addEventListener("visibilitychange",this.visibilityHandler,{signal});
    window.addEventListener("lacurada:preferences",((event:CustomEvent<Preferences>)=>{
      const changed=this.prefs.quality!==event.detail.quality; this.prefs=event.detail; this.print.configure(this.prefs);
      if(this.prefs.reducedMotion){this.tweens.cancelTag("camera:lean");this.placementMix=this.placement?1:0;}
      if(changed){this.engine.setHardwareScalingLevel(this.hardwareScale());this.chamber.setQuality(this.prefs.quality==="balanced");}
      this.resize();
    }) as EventListener,{signal});
    this.engine.onContextLostObservable.add(()=>document.body.classList.add("context-lost"));
    this.engine.onContextRestoredObservable.add(()=>document.body.classList.remove("context-lost"));
    this.canvas.dataset.view="seated"; this.resize();
  }
  private hardwareScale():number { return 1/Math.min(this.prefs.quality==="balanced"?1:1.6,window.devicePixelRatio||1); }
  private render=():void=>{
    if(this.disposed)return;
    const frameTime=this.engine.getDeltaTime(),dt=Math.min(frameTime,100);this.time+=dt/1000;
    this.tweens.update(Math.min(frameTime,500));
    this.chamber.update(this.time,this.prefs.reducedMotion); this.furniture.update(dt/1000,this.prefs.reducedMotion); this.print.update(dt/1000);this.updateEnemy(dt/1000);
    const smooth=1-Math.exp(-dt/160),parallax=this.prefs.reducedMotion?0:.018;
    this.yaw+=(this.targetYaw+this.pointer.x*parallax-this.yaw)*smooth;this.pitch+=(this.targetPitch+this.pointer.y*parallax*.5-this.pitch)*smooth;
    this.updateCamera();this.shake*=Math.exp(-dt/100);
    const texture=this.background.texture;if(texture instanceof Texture){texture.uOffset=this.backgroundOffset.x-this.yaw*.012;texture.vOffset=this.backgroundOffset.y+this.pitch*.01;}
    this.scene.render();this.projectTable();
  };
  private updateCamera():void {
    const w=this.canvas.clientWidth,h=Math.max(1,this.canvas.clientHeight),frame=tableCameraFrame(w,h,innerHeight,this.placementMix);
    const elevation=frame.elevation+this.pitch*.35, horizontal=frame.distance*Math.cos(elevation),shake=this.prefs.reducedMotion?0:this.shake;
    this.camera.position.set(Math.sin(this.yaw)*horizontal+Math.sin(this.time*70)*shake,.714+frame.distance*Math.sin(elevation)+Math.cos(this.time*83)*shake*.6,Math.cos(this.yaw)*horizontal);
    this.camera.setTarget(this.aim);this.camera.fov=frame.fov;
    Matrix.PerspectiveFovLHToRef(frame.fov,w/h,.08,60,this.projection);
    const m=this.projection.m;this.projection.setRowFromFloats(2,m[8],frame.offsetY,m[10],m[11]);
    this.camera.freezeProjectionMatrix(this.projection);
    this.canvas.dataset.cameraBlend=this.placementMix.toFixed(3);
  }
  /** Both meshes and DOM stock use these very same four-corner projections. */
  private projectTable():void {
    if(!this.cb.onProjected)return;
    this.cb.onProjected({board:BOARD_CORNERS.map(p=>this.project(new Vector3(...p))) as Quad,piles:{main:this.pileQuad("main"),side:this.pileQuad("side")},scale:this.plaqueQuad(SCALE_PLAQUE),bell:this.plaqueQuad(BELL_AREA),opponent:this.project(new Vector3(0,1.48,-4.7))});
  }
  private plaqueQuad(p:{x:number;y:number;z:number;width:number;depth:number}):Quad {
    return [[p.x+p.width/2,p.y,p.z-p.depth/2],[p.x-p.width/2,p.y,p.z-p.depth/2],[p.x-p.width/2,p.y,p.z+p.depth/2],[p.x+p.width/2,p.y,p.z+p.depth/2]].map(c=>this.project(new Vector3(...c))) as Quad;
  }
  private pileQuad(pile:DrawPile):Quad {
    const root=this.piles[pile];root.computeWorldMatrix(true);
    return [[PILE_SIZE.width/2,.103,-PILE_SIZE.depth/2],[-PILE_SIZE.width/2,.103,-PILE_SIZE.depth/2],[-PILE_SIZE.width/2,.103,PILE_SIZE.depth/2],[PILE_SIZE.width/2,.103,PILE_SIZE.depth/2]].map(p=>this.project(Vector3.TransformCoordinates(new Vector3(...p),root.getWorldMatrix()))) as Quad;
  }
  setPlacementMode(active:boolean):void {
    if(active===this.placement)return;this.placement=active;this.canvas.dataset.view=active?"overhead":"seated";
    const from=this.placementMix,to=active?1:0;
    if(this.prefs.reducedMotion){this.tweens.cancelTag("camera:lean");this.placementMix=to;this.cameraTransition=Promise.resolve();this.resize();return;}
    this.cameraTransition=this.tweens.add(active?440:540,k=>{this.placementMix=from+(to-from)*k;},{tag:"camera:lean",ease:easeInOut});
  }
  whenViewSettled():Promise<void> { return this.cameraTransition; }
  run():void { this.running=true;this.engine.runRenderLoop(this.render); }
  resize():void {
    if(this.disposed)return;this.engine.resize();this.updateCamera();
    // ResizeObserver can run between slow software-GL frames. Force BOTH view
    // and projection now so a resized hit target never uses yesterday's view.
    this.scene.setTransformMatrix(this.camera.getViewMatrix(true),this.camera.getProjectionMatrix(true));this.projectTable();
    const aspect=this.canvas.clientWidth/Math.max(1,this.canvas.clientHeight),texture=this.background.texture;
    if(texture instanceof Texture){texture.uScale=Math.min(1,aspect/(16/9));texture.vScale=Math.min(1,(16/9)/aspect);this.backgroundOffset.set((1-texture.uScale)/2,(1-texture.vScale)/2);texture.uOffset=this.backgroundOffset.x;texture.vOffset=this.backgroundOffset.y;}
  }
  setDepth(place:string,depth:string,boss:boolean):void {
    this.canvas.setAttribute("aria-label",`Деревянный стол. Глубина ${depth}, ${place}. ${boss?"За столом Король Желчи.":"Противник сидит по ту сторону свечей."} Выбор карты наклоняет взгляд над тремя рядами.`);
    this.targetYaw=0;this.targetPitch=0;this.setPlacementMode(false);
  }
  private cachedTexture(url:string):Texture {
    let texture=this.textureCache.get(url);if(!texture){texture=new Texture(url,this.scene);texture.anisotropicFilteringLevel=8;this.textureCache.set(url,texture);}return texture;
  }
  private buildPile(pile:DrawPile):TransformNode {
    const root=new TransformNode(pile==="main"?"Main deck stack":"Ember side deck stack",this.scene);root.position.copyFromFloats(PILE_POSITIONS[pile][0],PILE_POSITIONS[pile][1],PILE_POSITIONS[pile][2]);root.rotation.y=PILE_ANGLES[pile];
    const paper=material(this.scene,`${pile}: layered paper edges`,pile==="main"?"#928b6e":"#a3926d",.12);
    const back=material(this.scene,`${pile}: printed card back`,pile==="main"?"#d3c49d":"#bf9e69",.22);back.diffuseTexture=this.cachedTexture(CARD_BACK_URL);back.backFaceCulling=false;
    for(let i=0;i<5;i++){
      const card=CreateBox(`${pile}: stacked leaf ${i+1}`,{width:PILE_SIZE.width,height:.018,depth:PILE_SIZE.depth},this.scene);card.parent=root;card.position.y=i*.02;card.rotation.y=(i-2)*.008;card.material=paper;card.isPickable=false;
      if(i===4){const top=CreatePlane(`${pile}: top card back`,{width:PILE_SIZE.width-.02,height:PILE_SIZE.depth-.02},this.scene);top.parent=card;top.position.y=.011;top.rotation.x=Math.PI/2;top.material=back;top.isPickable=false;}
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
  setScale(value:number):void { this.furniture.setScale(value); }
  ringBell():void { this.furniture.ring(); }
  hideDefeatedEnemy():void { this.enemyRoot?.setEnabled(false); }

  async spawnEnemy(def:EnemyDef):Promise<void> {
    this.disposeEnemy();
    // Deliberately a seated shadow / eyes placeholder, NOT a standing enemy
    // illustration pretending to sit. Full original plates stay in the bestiary.
    const root=new TransformNode(`Seated presence — ${def.title}`,this.scene);root.position.set(0,-.70,-4.7);this.enemyRoot=root;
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
    const root=this.enemyRoot,mat=this.enemyMat;if(!root || !mat)return;
    const p=this.enemyProgress,motion=this.prefs.reducedMotion?0:1;
    let x=0,y=-.70+Math.sin(this.time*1.15)*.009*motion,z=-4.7,alpha=1-this.placementMix*.78;
    const flash=motion && this.enemyAnimation==="hit"?Math.sin(p*Math.PI):0;
    if(this.enemyAnimation==="spawn"){alpha*=p;y-=(1-p)*.10*motion;}
    if(this.enemyAnimation==="attack")z+=Math.sin(p*Math.PI)*.35*motion;
    if(this.enemyAnimation==="hit")x=Math.sin(p*18)*(1-p)*.035*motion;
    if(this.enemyAnimation==="death"){alpha*=1-p;y-=p*.18*motion;}
    root.position.set(x,y,z);root.rotation.y=this.yaw*.3;
    for(const m of this.enemyMaterials)m.alpha=alpha;
    mat.emissiveColor.set(.46+flash*.5,.58+flash*.15,.34);
    if(this.eyeLids){const cycle=this.time%7.1,blink=this.prefs.reducedMotion?1:cycle<.13?.08+Math.abs(cycle-.065)/.065*.92:1;this.eyeLids.scaling.y=blink;this.eyeLids.position.x=this.enemyHovered?this.pointer.x*.045:0;}
  }
  setTargeting(_targeting:boolean):void { /* Creatures target lanes, never the seated opponent. */ }
  setEnemyHover(hover:boolean):void { this.enemyHovered=hover; }
  async enemyHitAnim(blocked:boolean):Promise<void> {
    if(!blocked){this.shake=.016;this.print.impact(.5);}await this.animateEnemy(blocked?"block":"hit",220);
  }
  enemyAttackAnim():Promise<void> { return this.animateEnemy("attack",400); }
  enemyBlockAnim():Promise<void> { return this.animateEnemy("block",260); }
  async enemyDeathAnim():Promise<void> { await this.animateEnemy("death",700); }
  playerHitAnim():void { this.shake=.06;this.print.impact(.8); }
  burst(position:Vector3,hex:string,count:number,power:number):void {
    if(this.prefs.reducedMotion || this.disposed)return;const color=Color3.FromHexString(hex),particles=new ParticleSystem("Ink and ash",count,this.scene);
    particles.particleTexture=this.chamber.dot.clone();particles.emitter=position;
    particles.color1=new Color4(color.r,color.g,color.b,.9);particles.color2=new Color4(color.r*.6,color.g*.6,color.b*.6,.6);particles.colorDead=new Color4(0,0,0,0);
    particles.minSize=.018;particles.maxSize=.065;particles.minLifeTime=.22;particles.maxLifeTime=.65;particles.direction1=new Vector3(-1,-.4,-.5);particles.direction2=new Vector3(1,1,.5);particles.minEmitPower=power*.5;particles.maxEmitPower=power;particles.gravity=new Vector3(0,-.3,0);particles.manualEmitCount=count;particles.targetStopDuration=.2;particles.disposeOnStop=true;particles.start();
  }
  projectEnemy():{x:number;y:number} { return this.project(new Vector3(0,1.48,-4.7)); }
  projectPlayer():{x:number;y:number} { return this.project(new Vector3(0,.72,2.2)); }
  private project(world:Vector3):{x:number;y:number} {
    const p=Vector3.TransformCoordinates(world,this.scene.getTransformMatrix()),r=this.canvas.getBoundingClientRect();return {x:r.left+(p.x*.5+.5)*r.width,y:r.top+(-p.y*.5+.5)*r.height};
  }
  private disposeEnemy():void {
    this.tweens.cancelTag("enemy:animation");this.enemyRoot?.dispose(false,false);for(const mat of this.enemyMaterials)mat.dispose();this.enemyMaterials=[];this.enemyRoot=null;this.eyeLids=null;this.enemyMat=null;this.enemyHovered=false;
  }
  private bindPointer():void {
    const signal=this.abort.signal;let down=new Vector2(),origin=new Vector2(),pointerId:number|null=null,dragging=false;
    const pick=(x:number,y:number)=>this.scene.pick(x,y,mesh=>mesh.isEnabled() && !!mesh.metadata?.enemy);
    this.canvas.addEventListener("pointerdown",e=>{if(e.button!==0 || pointerId!==null)return;down.set(e.clientX,e.clientY);origin.set(this.targetYaw,this.targetPitch);pointerId=e.pointerId;dragging=false;this.canvas.setPointerCapture(pointerId);},{signal});
    this.canvas.addEventListener("pointermove",e=>{
      const r=this.canvas.getBoundingClientRect();this.pointer.set((e.clientX-r.left)/r.width*2-1,(e.clientY-r.top)/r.height*2-1);
      if(pointerId===e.pointerId){const dx=e.clientX-down.x,dy=e.clientY-down.y;if(Math.hypot(dx,dy)>5)dragging=true;if(dragging){this.targetYaw=Math.max(-.18,Math.min(.18,origin.x+dx*.0014));this.targetPitch=Math.max(-.08,Math.min(.1,origin.y+dy*.0007));}return;}
      this.cb.onEnemyHover(!!pick(e.clientX-r.left,e.clientY-r.top)?.pickedMesh?.metadata?.enemy);
    },{signal});
    this.canvas.addEventListener("pointerup",e=>{if(pointerId!==e.pointerId)return;if(!dragging){const r=this.canvas.getBoundingClientRect();if(pick(e.clientX-r.left,e.clientY-r.top)?.pickedMesh?.metadata?.enemy)this.cb.onEnemyPicked();}if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId);pointerId=null;},{signal});
    this.canvas.addEventListener("pointercancel",()=>{pointerId=null;dragging=false;},{signal});
    this.canvas.addEventListener("pointerleave",()=>{this.pointer.set(0,0);this.cb.onEnemyHover(false);},{signal});
  }
  dispose():void {
    if(this.disposed)return;this.disposed=true;this.running=false;this.abort.abort();this.observer.disconnect();this.tweens.clear();this.engine.stopRenderLoop();this.print.dispose();this.scene.dispose();this.engine.dispose();
  }
}
