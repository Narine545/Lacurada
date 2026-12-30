import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";

/** Event-only paper physics/ink. At rest burn=-1, so the complete original
 * remains opaque. Discard follows procedural paper coordinates, NEVER image
 * brightness. No foil, luminance key or permanent source-art edits. */
export class CardSurfaceEffects extends MaterialPluginBase {
  burn=-1;
  flash=0;
  offer=0;
  constructor(material:StandardMaterial,private seed:number) {
    super(material,"Live paper — char, ember edge and impact ink",190,{},true,true);
  }
  override getClassName():string {return "CardSurfaceEffects";}
  override getUniforms(){
    const declaration="#ifndef UNIFORMBUFFERS\nuniform vec4 cardPaperState;\n#endif";
    return {ubo:[{name:"cardPaperState",size:4,type:"vec4"}],vertex:declaration,fragment:declaration};
  }
  override bindForSubMesh(buffer:UniformBuffer):void {buffer.updateFloat4("cardPaperState",this.burn,this.flash,this.offer,this.seed*.173);}
  reset():void {this.burn=-1;this.flash=0;this.offer=0;}
  override getCustomCode(kind:string):Record<string,string>|null {
    if(kind==="vertex")return {CUSTOM_VERTEX_UPDATE_POSITION:`
      #ifdef UV1
        if (cardPaperState.x >= 0.0) {
          float curl = 1.0-smoothstep(0.0,0.25,abs(uv.y-(cardPaperState.x*1.36-0.08)));
          positionUpdated.y += curl * 0.14 * clamp(cardPaperState.x*3.0,0.0,1.0);
        }
      #endif
    `};
    if(kind!=="fragment")return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:`
        float paperHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7))+cardPaperState.w)*43758.5453); }
        float paperNoise(vec2 p) {
          vec2 cell=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
          return mix(mix(paperHash(cell),paperHash(cell+vec2(1.0,0.0)),f.x),mix(paperHash(cell+vec2(0.0,1.0)),paperHash(cell+vec2(1.0,1.0)),f.x),f.y);
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_FOG:`
        #ifdef DIFFUSE
          if(cardPaperState.x >= 0.0) {
            vec2 paperUV=vDiffuseUV;
            float grain=paperNoise(paperUV*9.0)*0.14+paperNoise(paperUV*29.0)*0.065;
            float torn=paperUV.y+grain+sin(paperUV.x*18.0+cardPaperState.w)*0.025;
            float edge=torn-(cardPaperState.x*1.36-0.08);
            if(edge<0.0)discard;
            float ember=1.0-smoothstep(0.0,0.032,edge);
            float charred=1.0-smoothstep(0.025,0.12,edge);
            color.rgb=mix(color.rgb,vec3(0.022,0.012,0.016),charred*0.94);
            color.rgb+=ember*mix(vec3(1.0,0.15,0.018),vec3(2.5,1.15,0.25),ember*ember);
          }
          color.rgb+=cardPaperState.y*vec3(0.27,0.16,0.065)*(0.28+color.rgb);
          color.rgb+=cardPaperState.z*vec3(0.18,0.018,0.026)*(0.35+color.rgb);
        #endif
      `,
    };
  }
}
