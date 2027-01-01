export type AuntExpression = "calm" | "talk" | "explain" | "laugh" | "crossed" | "crossedTalk" | "crossedReply" | "dreamy" | "amused" | "relaxed" | "facepalm" | "leaning";

export const AUNT_FRAME = {width:2752,height:1536} as const;
/** Static candle/bookcase registration, not a moving face landmark. Only five
 * source pixels above the shared frame are trimmed; no source file is edited. */
export const CROSSED_FRAME = {width:2096,height:1184,topInset:5} as const;

/** Cover the common world-space frame WITHOUT independent x/y stretching.
 * Babylon's V=1 is the top of these opaque photographs. */
export function portraitUVs(source:{width:number;height:number;topInset?:number}):{uScale:number;vScale:number;uOffset:number;vOffset:number} {
  const {width,height}=source;
  if(!Number.isFinite(width) || !Number.isFinite(height) || width<=0 || height<=0)throw new RangeError("Invalid portrait size");
  const aspect=AUNT_FRAME.width/AUNT_FRAME.height;
  const cropWidth=Math.min(width,height*aspect),cropHeight=cropWidth/aspect;
  const left=(width-cropWidth)/2,top=Math.max(0,Math.min(height-cropHeight,source.topInset??(height-cropHeight)/2));
  return {uScale:cropWidth/width,vScale:cropHeight/height,uOffset:left/width,vOffset:(height-top-cropHeight)/height};
}

/** Finish a dissolve before accepting the latest queued pose. Replacing the
 * overlay halfway through would pop the face/background to another image. */
export class AuntExpressionFade {
  current:AuntExpression="calm";
  target:AuntExpression="calm";
  private requested:AuntExpression="calm";
  private mix=1;
  get alpha():number {return this.mix*this.mix*(3-2*this.mix);}
  get active():boolean {return this.current!==this.target;}
  request(expression:AuntExpression):void {this.requested=expression;}
  update(dt:number,reduced:boolean,ready:(expression:AuntExpression)=>boolean):void {
    if(reduced){
      if(ready(this.requested))this.target=this.requested;
      this.current=this.target;this.mix=1;return;
    }
    if(!this.active && this.requested!==this.target && ready(this.requested)){
      this.target=this.requested;this.mix=0;
    }
    if(this.active){
      this.mix=Math.min(1,this.mix+Math.min(.055,Math.max(0,Number.isFinite(dt)?dt:0))/.28);
      if(this.mix===1)this.current=this.target;
    }
  }
}
