import type { Scene } from "@babylonjs/core/scene";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Node } from "@babylonjs/core/node";
import type { Layer } from "@babylonjs/core/Layers/layer";
import { Color4 } from "@babylonjs/core/Maths/math.color";

const ease=(n:number)=>{const p=Math.max(0,Math.min(1,n));return p*p*(3-2*p);};
export function entrancePose(progress:number):{player:number;enemy:number;room:number;hud:number} {
  return {player:ease(progress/.065),enemy:ease((progress-.045)/.065),room:ease((progress-.4)/.6),hud:ease((progress-.66)/.34)};
}
/** Advance in visible wall time, but present each important stage at least
 * once even after a stalled GPU frame. A 55ms physics cap stretched arrival
 * into a minute; unconstrained wall time could skip the candle-only pause. */
export function advanceEntranceClock(time:number,delta:number,duration:number):number {
  const next=Math.min(duration,time+Math.max(0,delta));
  for(const fraction of[.04,.11,.4,.66,1]){
    const boundary=fraction*duration;
    if(time<boundary && next>=boundary)return boundary;
  }
  return next;
}
/** Not two DOM candle stickers: only the actual sculpted life candles may
 * render in the dark. The same saved world then emerges behind them. All
 * original enabled/visibility values, including invisible hitboxes, survive. */
export class TableEntrance {
  private stock=new Map<AbstractMesh,{enabled:boolean;visibility:number;who:"player"|"enemy"|null}>();
  private backgroundEnabled:boolean;
  private backgroundAlpha:number;
  private clear:Color4;
  constructor(private scene:Scene,private background:Layer,private ignition:(player:number,enemy:number)=>void) {
    this.backgroundEnabled=background.isEnabled;this.backgroundAlpha=background.color.a;this.clear=scene.clearColor.clone();
    scene.clearColor=new Color4(0,0,0,1);this.apply(0);
  }
  apply(progress:number):void {
    const pose=entrancePose(progress);this.ignition(pose.player,pose.enemy);
    for(const mesh of this.scene.meshes){
      let original=this.stock.get(mesh);
      if(!original){
        let candle:Node|null=mesh.parent;
        while(candle && !candle.metadata?.lifeCandle)candle=candle.parent;
        original={enabled:mesh.isEnabled(false),visibility:mesh.visibility,who:candle?(candle.name.startsWith("player")?"player":"enemy"):null};this.stock.set(mesh,original);
      }
      const light=original.who?pose[original.who]:pose.room;
      mesh.setEnabled(original.enabled && light>0.0001);mesh.visibility=original.visibility*light;
    }
    this.background.isEnabled=this.backgroundEnabled && pose.room>0;this.background.color.a=this.backgroundAlpha*pose.room;
    this.scene.metadata={...this.scene.metadata,entrance:{progress,...pose,phase:progress<.4?"candles":"room"}};
  }
  finish():void {
    for(const[mesh,original]of this.stock)if(!mesh.isDisposed()){mesh.setEnabled(original.enabled);mesh.visibility=original.visibility;}
    this.stock.clear();this.ignition(1,1);this.background.isEnabled=this.backgroundEnabled;this.background.color.a=this.backgroundAlpha;this.scene.clearColor=this.clear;
    this.scene.metadata={...this.scene.metadata,entrance:{progress:1,player:1,enemy:1,room:1,hud:1,phase:"ready"}};
  }
}
