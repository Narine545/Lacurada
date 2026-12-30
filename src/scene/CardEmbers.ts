import type { Scene } from "@babylonjs/core/scene";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";

/** Finite flecks of hot paper, not ambient dust or a screen-space fire overlay.
 * Every emitter is world-space, depth tested below the real held stock. */
export class CardEmbers {
  private texture:DynamicTexture;
  private active=new Map<ParticleSystem,number>();
  private time=0;
  constructor(private scene:Scene) {
    this.texture=new DynamicTexture("Tapered glowing paper fibres",{width:64,height:128},scene,true,Texture.TRILINEAR_SAMPLINGMODE);
    this.texture.hasAlpha=true;const c=this.texture.getContext() as unknown as CanvasRenderingContext2D;
    c.clearRect(0,0,64,128);
    const light=c.createLinearGradient(0,12,0,116);light.addColorStop(0,"#fff7d400");light.addColorStop(.25,"#fff5cbaa");light.addColorStop(.5,"#fff9e9");light.addColorStop(.75,"#ffb268bd");light.addColorStop(1,"#c13b2300");
    c.fillStyle=light;c.shadowColor="#ed6919";c.shadowBlur=5;
    c.beginPath();c.moveTo(32,8);c.bezierCurveTo(47,38,40,75,30,119);c.bezierCurveTo(17,80,21,45,32,8);c.fill();this.texture.update(false);
  }
  burst(at:Vector3,kind:"burn"|"hit"|"block"="burn"):void {
    if(this.active.size>=4){const oldest=this.active.keys().next().value;oldest?.dispose(false);}
    const p=new ParticleSystem(`World paper ${kind} — finite event`,24,this.scene);this.active.set(p,this.time+1.45);
    p.particleTexture=this.texture;p.emitter=at.clone();p.renderingGroupId=1;
    p.minEmitBox=new Vector3(-.09,0,-.07);p.maxEmitBox=new Vector3(.09,.025,.07);
    p.direction1=new Vector3(-.5,.45,-.45);p.direction2=new Vector3(.5,1.2,.45);
    p.minEmitPower=.22;p.maxEmitPower=kind==="burn" ? .68 : .95;p.gravity=new Vector3(0,-.65,0);
    p.minSize=.018;p.maxSize=kind==="burn" ? .055 : .04;p.minScaleX=.35;p.maxScaleX=.8;p.minScaleY=.7;p.maxScaleY=1.6;
    p.updateSpeed=1/60;p.minLifeTime=.25;p.maxLifeTime=kind==="burn" ? .95 : .46;
    p.minAngularSpeed=-2.2;p.maxAngularSpeed=2.2;
    p.color1=kind==="block"?new Color4(.6,.9,1,.95):new Color4(1,.64,.22,1);
    p.color2=kind==="block"?new Color4(.3,.6,.75,.7):new Color4(.85,.20,.055,.9);p.colorDead=new Color4(.08,.06,.065,0);
    p.blendMode=ParticleSystem.BLENDMODE_STANDARD;p.manualEmitCount=kind==="burn"?12:8;p.emitRate=0;p.targetStopDuration=.12;p.disposeOnStop=false;
    p.onDisposeObservable.add(()=>this.active.delete(p));p.start();
  }
  update(time:number):void {this.time=time;for(const[p,end]of this.active)if(time>=end)p.dispose(false);}
  clear():void {for(const p of [...this.active.keys()])p.dispose(false);this.active.clear();}
  dispose():void {this.clear();this.texture.dispose();}
}
