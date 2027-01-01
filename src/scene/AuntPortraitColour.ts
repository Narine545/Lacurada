import {MaterialPluginBase} from "@babylonjs/core/Materials/materialPluginBase";
import type {StandardMaterial} from "@babylonjs/core/Materials/standardMaterial";
import type {UniformBuffer} from "@babylonjs/core/Materials/uniformBuffer";
import type {AuntExpression} from "./AuntPortraitComposition";

type Ellipse=readonly [number,number,number,number];
export const PORTRAIT_COLOUR_UNIFORMS=["auntHead","auntFigure","auntHem","auntLeftArm","auntRightArm"] as const;
type Region=typeof PORTRAIT_COLOUR_UNIFORMS[number];
export type PortraitColourArea=Record<Region,Ellipse>;
const seated:PortraitColourArea={
  auntHead:[.505,.213,.113,.192],auntFigure:[.518,.557,.210,.318],auntHem:[.535,.811,.253,.124],
  auntLeftArm:[.325,.652,.094,.244],auntRightArm:[.707,.696,.090,.188],
};
const crossed:PortraitColourArea={...seated,auntLeftArm:[.402,.584,.075,.194],auntRightArm:[.634,.675,.106,.100]};
const gesturing:PortraitColourArea={...seated,auntRightArm:[.731,.509,.080,.203]};
const covered:PortraitColourArea={...seated,auntRightArm:[.604,.424,.087,.201]};
const facepalm:PortraitColourArea={...seated,auntHead:[.505,.229,.113,.203],auntRightArm:[.631,.397,.092,.183]};
const leaning:PortraitColourArea={...seated,auntHead:[.513,.225,.112,.193],auntFigure:[.521,.57,.212,.321]};
const relaxed:PortraitColourArea={...seated,auntHead:[.482,.245,.112,.187],auntLeftArm:[.345,.303,.126,.193],auntRightArm:[.634,.326,.120,.154]};

/** Authored spatial windows, never a skin-colour test or luminance/alpha key.
 * They restore pigment on the opaque figure, not illumination of the room. */
export function portraitColourArea(expression:AuntExpression):PortraitColourArea {
  if(expression==="facepalm")return facepalm;
  if(expression==="leaning")return leaning;
  if(expression==="relaxed")return relaxed;
  if(expression==="amused")return covered;
  if(expression==="talk" || expression==="explain")return gesturing;
  if(expression==="crossed" || expression==="crossedTalk" || expression==="crossedReply" || expression==="dreamy")return crossed;
  return seated;
}
const smooth=(a:number,b:number,n:number)=>{const t=Math.max(0,Math.min(1,(n-a)/(b-a)));return t*t*(3-2*t);};
/** CPU reference for exactly the same feathered spatial mask as the GPU. */
export function portraitColourAt(u:number,v:number,expression:AuntExpression):number {
  const edge=smooth(0,.025,Math.min(u,v,1-u,1-v));
  return edge*Math.max(...Object.values(portraitColourArea(expression)).map(([x,y,rx,ry])=>1-smooth(.5,1,((u-x)/rx)**2+((v-y)/ry)**2)));
}
export const PORTRAIT_COLOUR_GLSL=`
float auntPigmentPool(vec2 uv,vec4 area){vec2 p=(uv-area.xy)/area.zw;return 1.0-smoothstep(0.5,1.0,dot(p,p));}
float auntPigmentMask(vec2 uv){
  float edge=smoothstep(0.0,0.025,min(min(uv.x,1.0-uv.x),min(uv.y,1.0-uv.y)));
  float face=auntPigmentPool(uv,auntHead),body=auntPigmentPool(uv,auntFigure),hem=auntPigmentPool(uv,auntHem);
  return edge*max(max(face,max(body,hem)),max(auntPigmentPool(uv,auntLeftArm),auntPigmentPool(uv,auntRightArm)));
}`;
export const PORTRAIT_COLOUR_PLUGIN="Aunt — original pigment, no added light";

/** Return the source's display RGB AFTER the room's exposure/tone mapping, only
 * inside the figure's soft spatial window. No face fill, saturation boost,
 * highlight lift, painted eyes or source-file edits. Alpha stays untouched. */
export class AuntPortraitColour extends MaterialPluginBase {
  expression:AuntExpression="calm";
  strength=1;
  constructor(material:StandardMaterial){super(material,PORTRAIT_COLOUR_PLUGIN,180,{},true,true);}
  override getClassName():string{return "AuntPortraitColour";}
  override getUniforms(){
    return {ubo:[...PORTRAIT_COLOUR_UNIFORMS.map(name=>({name,size:4,type:"vec4"})),{name:"auntPigmentStrength",size:1,type:"float"}],
      fragment:`#ifndef UNIFORMBUFFERS\n${PORTRAIT_COLOUR_UNIFORMS.map(name=>`uniform vec4 ${name};`).join("\n")}\nuniform float auntPigmentStrength;\n#endif`};
  }
  override bindForSubMesh(buffer:UniformBuffer):void {
    const area=portraitColourArea(this.expression);
    for(const name of PORTRAIT_COLOUR_UNIFORMS)buffer.updateFloat4(name,...area[name]);
    buffer.updateFloat("auntPigmentStrength",this.strength);
  }
  override getCustomCode(kind:string):Record<string,string>|null {
    if(kind==="vertex")return {CUSTOM_VERTEX_DEFINITIONS:"varying vec2 vAuntFrameUV;",CUSTOM_VERTEX_MAIN_END:"vAuntFrameUV=uv;"};
    if(kind!=="fragment")return null;
    return {CUSTOM_FRAGMENT_DEFINITIONS:`varying vec2 vAuntFrameUV;\n${PORTRAIT_COLOUR_GLSL}`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR:`
        #ifdef EMISSIVE
          vec3 auntSource=TEXRD(emissiveSampler,vEmissiveUV).rgb;
          #ifdef IMAGEPROCESSINGPOSTPROCESS
            auntSource=toLinearSpace(auntSource);
          #endif
          color.rgb=mix(color.rgb,auntSource,auntPigmentStrength*auntPigmentMask(vec2(vAuntFrameUV.x,1.0-vAuntFrameUV.y)));
        #endif
      `};
  }
}
