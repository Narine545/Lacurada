import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture';
import {Effect} from '@babylonjs/core/Materials/effect';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Scene} from '@babylonjs/core/scene';
import type {WalkGraphics} from './walkGraphics';

const vertex=`precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color; attribute vec4 aux;
uniform mat4 world; uniform mat4 viewProjection; uniform float uTime; uniform float uWind;
varying vec3 vWorld; varying vec3 vNormal; varying vec2 vUV; varying vec4 vColor; varying vec4 vAux;
void main(){vec3 p=position;float w=aux.y*uWind;float gust=sin(uTime*.65+p.z*.14+p.x*.19)+.35*sin(uTime*1.3+p.x*.7);
p.x+=gust*w*.22;p.z+=cos(uTime*.56+p.x*.16)*w*.13;
vec4 wp=world*vec4(p,1.);vWorld=wp.xyz;vNormal=normalize(mat3(world)*normal);vUV=uv;vColor=color;vAux=aux;gl_Position=viewProjection*wp;}`;
const fragment=`precision highp float;
varying vec3 vWorld; varying vec3 vNormal; varying vec2 vUV; varying vec4 vColor; varying vec4 vAux;
uniform sampler2D uMap;uniform vec3 uCam;uniform vec3 uTint;uniform float uCut;uniform float uLeaf;uniform float uAO;uniform float uAir;uniform float uEmission;uniform float uInside;uniform float uPolish;
void main(){vec4 tex=texture2D(uMap,vUV);if(tex.a<uCut)discard;
vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
vec3 sun=normalize(vec3(-.48,.62,.38));float nd=max(dot(n,sun),0.);float ambient=.33+.27*(n.y*.5+.5);
float ao=mix(1.,vAux.x,uAO);vec3 base=pow(max(tex.rgb,vec3(.001)),vec3(1.9))*vColor.rgb*2.*uTint;
base=mix(base,base*vec3(.57,.75,.43),vColor.a*.48);
vec3 light=vec3(.46,.55,.68)*ambient+vec3(1.15,1.00,.73)*nd*.88;
light+=vec3(.9,.43,.12)*vAux.w*1.2;light+=uLeaf*vec3(.22,.24,.08)*pow(max(dot(-n,sun),0.),2.);
vec3 roomLight=vec3(.19,.22,.28)*(.45+.35*(n.y*.5+.5))+vec3(.75,.39,.15)*vAux.w*1.5;
light=mix(light,roomLight,vAux.z);
vec3 c=base*light*mix(.30,1.,ao);c+=base*uEmission;
vec3 viewDir=normalize(uCam-vWorld);float glint=pow(max(0.,dot(n,normalize(viewDir+sun))),38.);
c+=vec3(.8,.73,.57)*uPolish*(glint*.38+pow(1.-max(0.,dot(n,viewDir)),4.)*.06);
float d=length(vWorld-uCam);float interior=uInside;
float low=exp(-max(0.,(vWorld.y+uCam.y)*.5)*.8);float fog=(1.-exp(-d*(.010+low*.025)))*uAir*(1.-interior*.99);
vec3 mist=mix(vec3(.21,.25,.29),vec3(.30,.32,.36),max(0.,normalize(vWorld-uCam).y));
c=sqrt(max(c,vec3(0.)));c=mix(c,mist,min(.92,fog));gl_FragColor=vec4(c,tex.a);}`;
const skyVertex=`precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 vDir;void main(){vDir=position;vec4 p=worldViewProjection*vec4(position,1.);gl_Position=p.xyww;}`;
const skyFragment=`precision highp float;varying vec3 vDir;uniform float uTime;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.52+noise(p*2.03+11.)*.27+noise(p*4.1-3.)*.14+noise(p*8.2)*.07;}
void main(){vec3 d=normalize(vDir);float y=max(d.y,0.);vec3 c=mix(vec3(.34,.34,.40),vec3(.055,.095,.165),smoothstep(0.,.72,y));
vec2 p=d.xz/(y+.20)*1.8+vec2(uTime*.001,0.);float n=fbm(p);float cloud=smoothstep(.44,.72,n)*smoothstep(-.06,.08,d.y);
float edge=fbm(p+vec2(.06,-.03));vec3 cc=mix(vec3(.19,.23,.30),vec3(.53,.38,.31),smoothstep(.38,.65,edge));c=mix(c,cc,cloud*.78);
float sun=pow(max(0.,dot(d,normalize(vec3(-.66,.16,-.73)))),7.);c+=vec3(.24,.095,.035)*sun;
float stars=step(.9995,h(floor(d.xz/(d.y+.2)*550.)))*smoothstep(.2,.7,d.y)*(1.-cloud);c+=stars*.26;gl_FragColor=vec4(c,1.);}`;

export function makeCanvasTexture(scene:Scene,name:string,size:number|{width:number;height:number},paint:(ctx:CanvasRenderingContext2D,width:number,height:number)=>void):DynamicTexture {
  const dimensions=typeof size==='number'?{width:size,height:size}:size;
  const tex=new DynamicTexture(name,dimensions,scene,true);const ctx=tex.getContext() as unknown as CanvasRenderingContext2D;paint(ctx,dimensions.width,dimensions.height);tex.update(true);tex.wrapU=tex.wrapV=Texture.WRAP_ADDRESSMODE;tex.anisotropicFilteringLevel=8;return tex;
}
export class ApproachMaterials {
  private live:ShaderMaterial[]=[];
  readonly textures=new Map<string,Texture>();
  readonly sky:ShaderMaterial;
  constructor(private scene:Scene){
    Effect.ShadersStore.moranaWalkVertexShader=vertex;Effect.ShadersStore.moranaWalkFragmentShader=fragment;
    Effect.ShadersStore.moranaSkyVertexShader=skyVertex;Effect.ShadersStore.moranaSkyFragmentShader=skyFragment;
    this.sky=new ShaderMaterial('The held sunset — layered clouds above Morana’s hidden clearing',scene,'moranaSky',{attributes:['position'],uniforms:['worldViewProjection','uTime']});
    this.sky.backFaceCulling=false;this.sky.disableDepthWrite=true;
  }
  texture(file:string):Texture {
    let t=this.textures.get(file);if(!t){t=new Texture(`/arrival/castlemage/${file}`,this.scene,false,true);t.anisotropicFilteringLevel=8;this.textures.set(file,t);}return t;
  }
  surface(name:string,map:Texture,tint=[1,1,1],options:{leaf?:boolean;cut?:number;emission?:number;polish?:number}={}):ShaderMaterial {
    const m=new ShaderMaterial(name,this.scene,'moranaWalk',{attributes:['position','normal','uv','color','aux'],uniforms:['world','viewProjection','uCam','uTime','uWind','uTint','uCut','uLeaf','uAO','uAir','uEmission','uInside','uPolish'],samplers:['uMap'],needAlphaTesting:!!options.cut});
    m.setTexture('uMap',map);m.setVector3('uTint',new Vector3(...tint));m.setFloat('uPolish',options.polish??0);m.setFloat('uCut',options.cut??0);m.setFloat('uLeaf',options.leaf?1:0);m.setFloat('uWind',options.leaf?1:0);m.setFloat('uEmission',options.emission??0);m.backFaceCulling=!options.leaf;
    m.setFloat('uInside',0);m.setFloat('uAO',1);m.setFloat('uAir',1);m.setVector3('uCam',new Vector3(0,1.7,14));m.setFloat('uTime',0);this.live.push(m);return m;
  }
  update(time:number,eye:Vector3,prefs:WalkGraphics,reduced:boolean,inside=false):void {for(const m of this.live){m.setFloat('uInside',inside?1:0);m.setFloat('uTime',time);m.setFloat('uWind',reduced?0:m.name.includes('foliage')?1:0);m.setFloat('uAO',prefs.contactAO?1:0);m.setFloat('uAir',prefs.air?1:0);m.setVector3('uCam',eye);}this.sky.setFloat('uTime',reduced?0:time);}
}
