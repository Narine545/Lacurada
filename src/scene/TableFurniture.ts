import type { Scene } from "@babylonjs/core/scene";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { material, textureFromCanvas, type RitualChamber } from "./RitualChamber";
import { canvas } from "./textures";
import { cord, ovalPath, turned } from "./craftedGeometry";
import { CANDLE_POSITIONS, BELL_AREA } from "./tableLayout";
import { advanceBell, pullBell, restingBell } from "./bellPhysics";
import { springStep } from "./handLayout";
import { candleFlame } from "./candleFlame";
import {bakeLocalContact} from "./TableContactAO";

interface LifeCandle { who:"player"|"enemy"; root: TransformNode; wax: TransformNode; flame: TransformNode; light: PointLight; height: number; life: number; velocity: number; target: number; phase: number }
/** Profiled, hollow metalwork, sculpted wax and an articulated hanging bell.
 * No decorative balance, graph plaque, desktop bell or duplicate life gauge. */
export class TableFurniture {
  private candles: LifeCandle[]=[];
  private links: Mesh[]=[];
  private bell: TransformNode;
  private pullChain: TransformNode;
  private pullLinks: Mesh[]=[];
  private clapper: TransformNode;
  private state=restingBell();
  private time=0;
  private ignition={player:1,enemy:1};
  constructor(private scene:Scene,private room:RitualChamber) {
    const brass=material(scene,"Aged brass — polished at the touched edges","#94764a",.025);
    brass.specularColor=Color3.FromHexString("#c3ac80");brass.specularPower=90;brass.roughness=.30;brass.backFaceCulling=false;
    const [image,ctx]=canvas(256),pixels=ctx.createImageData(256,256);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const n=.84+.055*Math.sin(x*.17+y*.12)+.07*Math.sin(y*2.1)+.025*Math.sin(x*2.7+y*3.4),i=(y*256+x)*4;
      pixels.data[i]=230*n;pixels.data[i+1]=213*n;pixels.data[i+2]=176*n;pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);brass.diffuseTexture=textureFromCanvas(scene,image,"Fine brushed patina, not flat yellow metal");
    const dark=material(scene,"Oxidation inside the bell","#3b2b1b",.015);dark.specularColor.set(.07,.05,.025);
    const wick=material(scene,"Braided charred cotton","#272019",.01);
    const wax=material(scene,"Ivory beeswax","#e1c997",.04);wax.specularColor.set(.15,.12,.07);wax.specularPower=45;
    const roseWax=material(scene,"Honey beeswax","#bf9963",.04);roseWax.specularColor.set(.12,.09,.05);roseWax.specularPower=40;
    for(const[who,pos]of Object.entries(CANDLE_POSITIONS)){
      const root=new TransformNode(`${who} life candle`,scene);root.position.set(pos[0],pos[1],pos[2]);
      const holder=turned(`${who}: fluted candle holder, rolled saucer and turned stem`,scene,
        [[0,0],[.25,.008],[.34,.022],[.36,.045],[.355,.065],[.31,.08],[.22,.095],[.13,.13],[.08,.18],[.075,.24],[.11,.27],[.14,.28],[.145,.31],[.12,.33],[0,.33]],64,
        (r,y,a)=>r*(1+(y>.09 && y<.28?.035: .008)*Math.cos(a*16)));
      holder.parent=root;holder.material=brass;holder.receiveShadows=true;room.shadow.addShadowCaster(holder);
      bakeLocalContact(holder,(x,z)=>Math.hypot(x,z)<=.37?0:NaN,.14,.38);
      const body=new TransformNode(`${who}: slowly consumed wax`,scene);body.parent=root;body.position.y=.31;
      const h=who==="player"?.82:1.05,mat=who==="player"?wax:roseWax;
      const candle=turned(`${who}: individually sculpted beeswax`,scene,
        [[0,0],[.15,0],[.155,.025],[.149,h*.24],[.151,h*.56],[.148,h*.86],[.15,h-.045],[.135,h+.007],[.115,h+.022],[.085,h-.018],[.025,h-.027],[0,h-.027]],72,
        (r,y,a)=>r*(1+.018*Math.sin(a*7+y*14)+.012*Math.sin(a*13-y*22)));
      candle.parent=body;candle.material=mat;candle.receiveShadows=true;room.shadow.addShadowCaster(candle);
      bakeLocalContact(candle,(x,z)=>Math.hypot(x,z)<=.16?0:NaN,.15,.29);
      for(let i=0;i<9;i++){
        const a=i*2.399,depth=.12+(Math.sin(i*4.13)+1)*h*.21;
        const path=Array.from({length:14},(_,j)=>{const t=j/13,r=.15+.011*Math.sin(t*Math.PI),angle=a+Math.sin(t*4+i)*.035;return new Vector3(Math.cos(angle)*r,h-.006-t*depth,Math.sin(angle)*r);});
        const drip=cord(`${who}: hardened wax tear ${i+1}`,scene,path,.012+(i%3)*.003,8);drip.parent=body;drip.material=mat;
      }
      const pool=turned(`${who}: recessed liquid wax pool`,scene,[[0,h-.024],[.075,h-.024],[.085,h-.020],[.08,h-.016],[0,h-.016]],48);pool.parent=body;pool.material=mat;
      const cotton=cord(`${who}: bent braided wick`,scene,[new Vector3(0,h-.02,0),new Vector3(.008,h+.025,0),new Vector3(-.002,h+.052,.008)],.010,8);cotton.parent=body;cotton.material=wick;
      const flame=new TransformNode(`${who}: living flame`,scene);flame.parent=root;flame.position.y=.31+h+.025;
      const lightEnvelope=candleFlame(scene,who);lightEnvelope.parent=flame;room.glow.addIncludedOnlyMesh(lightEnvelope);
      const light=new PointLight(`${who}: real candle light`,new Vector3(pos[0],.31+h+.10,pos[2]),scene);light.diffuse=Color3.FromHexString("#ffc477");light.intensity=.36;light.range=4;
      this.candles.push({who:who as "player"|"enemy",root,wax:body,flame,light,height:h,life:1,velocity:0,target:1,phase:who==="player"?0:2.8});
    }
    // Every link has a real aperture and alternates through its neighbour.
    for(let i=0;i<29;i++){
      const link=cord(`Ceiling chain: interlocked oval ${i+1}`,scene,ovalPath(.033,.057,24),.008,8,true);link.material=brass;this.links.push(link);
    }
    this.bell=new TransformNode("Hanging bell — pendulum mass",scene);
    const body=turned("Hollow hand bell — continuous swept profile and rolled lip",scene,
      [[0,0],[.045,-.015],[.066,-.04],[.064,-.10],[.095,-.12],[.135,-.18],[.151,-.27],[.175,-.38],[.228,-.49],[.294,-.555],[.324,-.57],[.331,-.59],[.322,-.614],[.298,-.62],
       [.282,-.604],[.279,-.578],[.221,-.52],[.164,-.42],[.129,-.28],[.107,-.195],[.075,-.16],[.028,-.135],[0,-.135]],96);
    body.parent=this.bell;body.material=brass;room.shadow.addShadowCaster(body);
    const loop=cord("Bell crown eyelet",scene,ovalPath(.045,.067),.014,10,true);loop.parent=this.bell;loop.position.y=.045;loop.material=brass;
    for(const y of[-.27,-.31,-.525]){
      const band=turned("Fine chased moulding around the bell",scene,[[.153,y+.007],[.161,y],[.153,y-.009]],80,(r,_y,a)=>r+.002*Math.cos(a*64));
      if(y<-.4)band.scaling.x=band.scaling.z=1.72;band.parent=this.bell;band.material=brass;
    }
    this.clapper=new TransformNode("Separately suspended clapper",scene);this.clapper.parent=this.bell;this.clapper.position.y=-.17;
    const tongue=turned("Bell tongue with pear-shaped striking weight",scene,[[0,0],[.015,0],[.013,-.28],[.040,-.32],[.052,-.36],[.042,-.405],[0,-.42]],36);tongue.parent=this.clapper;tongue.material=dark;
    // The small reachable chain belongs to the clapper. It visibly tensions
    // down first, then releases; no invented arm reaches into the scene.
    this.pullChain=new TransformNode("Reachable pull-chain below the bell",scene);this.pullChain.parent=this.bell;this.pullChain.position.y=-.59;
    for(let i=0;i<8;i++){
      const link=cord(`Pull-chain: closed oval ${i+1}`,scene,ovalPath(.017,.033,20),.0055,8,true);link.parent=this.pullChain;link.position.y=-i*.052;link.rotation.y=i%2*Math.PI/2;link.material=brass;this.pullLinks.push(link);
    }
    const handle=cord("Polished finger ring at the end of the pull-chain",scene,ovalPath(.046,.061,32),.010,10,true);handle.parent=this.pullChain;handle.position.y=-.47;handle.material=brass;
    this.bell.metadata={hangingBell:true,physics:"damped-pendulum-with-clapper"};this.update(0,true);
  }
  setScale(value:number):void {
    const scale=Math.max(-5,Math.min(5,value));this.candles[0].target=(5+Math.min(0,scale))/5;this.candles[1].target=(5-Math.max(0,scale))/5;
  }
  /** A durable entrance gate; frame updates must not relight a hidden room. */
  setIgnition(player:number,enemy:number):void {
    this.ignition={player,enemy};
    this.candles.forEach(c=>this.flameState(c,false));
  }
  private flameState(c:LifeCandle,reduced:boolean):void {
    const ignition=this.ignition[c.who],alive=c.life>.018 && ignition>.001;
    const flicker=reduced?1:1+Math.sin(this.time*9+c.phase)*.032+Math.sin(this.time*17+c.phase)*.017;
    c.flame.setEnabled(alive);
    const catchLight=.75+.25*ignition;
    c.flame.scaling.set(.96/flicker*catchLight,flicker*catchLight,catchLight);
    c.flame.rotation.z=reduced?0:Math.sin(this.time*4+c.phase)*.035;
    c.light.position.y=c.flame.position.y+.08;
    c.light.intensity=alive?.36*flicker*(.45+c.life*.55)*ignition:0;
  }
  ring():void {pullBell(this.state);}
  getBellCorners():Vector3[]{
    this.bell.computeWorldMatrix(true);return[[.43,.08,0],[-.43,.08,0],[-.43,-1.22,0],[.43,-1.22,0]].map(p=>Vector3.TransformCoordinates(new Vector3(...p),this.bell.getWorldMatrix()));
  }
  update(dt:number,reduced:boolean):void {
    this.time+=dt;if(reduced)this.state=restingBell();else advanceBell(this.state,dt);
    const angle=this.state.angle,stretch=this.state.stretch,length=2.55;
    this.links.forEach((link,i)=>{
      const t=(i+.5)/29,d=t*length,a=angle*(.84+.16*t);
      link.position.set(BELL_AREA.x+Math.sin(a)*d,4.4-Math.cos(a)*d-stretch*t*t,BELL_AREA.z+Math.sin(angle*.6)*d*.10);
      link.rotation.set(0,(i%2)*Math.PI/2,-a);
    });
    this.bell.position.set(BELL_AREA.x+Math.sin(angle)*length,4.4-Math.cos(angle)*length-stretch,BELL_AREA.z+Math.sin(angle*.6)*length*.10);
    this.bell.rotation.set(0,0,-angle);this.clapper.rotation.z=this.state.clapper;
    const pull=Math.max(0,stretch)*2.4;
    this.pullChain.position.y=-.59-pull;this.pullChain.rotation.z=this.state.clapper*.32-angle*.2;
    this.pullLinks.forEach((link,i)=>{link.position.x=Math.sin(i*.45)*Math.min(.025,Math.abs(this.state.velocity)*.025);});
    this.candles.forEach(c=>{
      [c.life,c.velocity]=reduced?[c.target,0]:springStep(c.life,c.velocity,c.target,dt,6);
      const height=.2+c.life*.8;
      c.wax.scaling.y=height;c.flame.position.y=.31+c.height*height+.025;
      this.flameState(c,reduced);
      c.root.metadata={lifeCandle:true,remaining:Math.round(c.target*5),max:5};
    });
    this.scene.metadata={...this.scene.metadata,bell:{angle:this.state.angle,clapper:this.state.clapper,stretch:this.state.stretch,pullExtension:pull}};
  }
}
