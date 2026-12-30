import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";

/** Soft, image-space fill lights, in coordinates measured from the ORIGINAL's
 * top-left. All four expressions share the same camera/framing. Compact pools
 * leave the room boundaries unchanged, so no bright rectangle appears. */
export const PORTRAIT_FILL = [
  { x:.51, y:.40, rx:.32, ry:.55, strength:.065 },
  { x:.51, y:.215, rx:.13, ry:.24, strength:.28 },
  { x:.51, y:.176, rx:.079, ry:.072, strength:.29 },
] as const;

/** CPU reference for the same bounded GLSL falloff, useful without WebGL. */
export function portraitFillAt(u:number,v:number):number {
  const edge=Math.max(0,Math.min(1,Math.min(u,v,1-u,1-v)/.06));
  return edge*edge*(3-2*edge)*PORTRAIT_FILL.reduce((sum,p)=>{
    const r=Math.min(1,((u-p.x)/p.rx)**2+((v-p.y)/p.ry)**2);
    return sum+p.strength*(1-r*r*(3-2*r));
  },0);
}
const glsl=(n:number)=>n.toFixed(5);
const pools=PORTRAIT_FILL.map(p=>`${glsl(p.strength)} * auntLightPool(auntUV, vec2(${glsl(p.x)}, ${glsl(p.y)}), vec2(${glsl(p.rx)}, ${glsl(p.ry)}))`).join(" +\n");

/** The source photographs stay opaque and untouched. This is a small, static
 * fill BEFORE the existing scene grade, not a global exposure change, alpha
 * key, painted eye/catchlight, glow layer or new full-screen post-process. */
export class AuntPortraitLight extends MaterialPluginBase {
  constructor(material:StandardMaterial) {
    super(material,"Aunt — soft window fill, with readable eyes",180,{},true,true);
  }
  override getClassName():string {return "AuntPortraitLight";}
  override getCustomCode(shaderType:string):Record<string,string>|null {
    if(shaderType!=="fragment")return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:`
        float auntLightPool(vec2 uv, vec2 centre, vec2 radius) {
          vec2 p = (uv-centre)/radius;
          return 1.0-smoothstep(0.0,1.0,dot(p,p));
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_FOG:`
        #ifdef EMISSIVE
          vec2 auntUV = vec2(vEmissiveUV.x,1.0-vEmissiveUV.y);
          float auntEdge = smoothstep(0.0,0.06,min(min(auntUV.x,1.0-auntUV.x),min(auntUV.y,1.0-auntUV.y)));
          float auntFill = auntEdge * (${pools});
          // A neutral-cool reflected fill recovers the authored facial detail.
          // Multiplicative toe: true black remains black, white remains white.
          color.rgb += color.rgb * (vec3(1.0)-color.rgb) * auntFill * vec3(0.96,0.99,1.03);
        #endif
      `,
    };
  }
}
