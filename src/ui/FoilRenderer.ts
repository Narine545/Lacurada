import { readPreferences } from "../preferences";
import { projectiveMatrix, type Quad } from "./projective";

// A physical finish, not a transparency key. The original image below this
// layer is ALWAYS opaque. Random fixed microfacets catch a moving light; thin
// film interference changes colour with the actual viewing direction.
export const FOIL_VERTEX = `
attribute vec2 a_uv;
uniform mat3 u_quad;
uniform vec2 u_resolution;
varying vec2 v_uv;
void main() {
  vec3 p = u_quad * vec3(a_uv, 1.0);
  gl_Position = vec4(2.0*p.x/u_resolution.x-p.z, p.z-2.0*p.y/u_resolution.y, 0.0, p.z);
  v_uv = a_uv;
}`;
export const FOIL_FRAGMENT = `
precision highp float;
varying vec2 v_uv;
uniform vec3 u_view;
uniform vec3 u_light;
uniform vec3 u_tint;
uniform float u_seed;
uniform float u_pattern;
uniform float u_text;
uniform float u_time;
vec2 random2(vec2 p) {
  return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)))+u_seed)*43758.5453);
}
vec3 interference(float phase) {
  return .5+.5*cos(6.2831853*(phase+vec3(.0,.33,.67)));
}
void main() {
  vec2 uv=v_uv;
  vec3 V=normalize(u_view), L=normalize(u_light), H=normalize(V+L);
  // Rolled sheet curvature and fine embossed grooves, not a sliding gradient.
  float groove=sin((uv.x*cos(u_pattern)+uv.y*sin(u_pattern))*310.0+u_seed)*.014;
  vec2 emboss=(random2(floor(uv*vec2(9.0,13.5)))-.5)*.036;
  vec3 N=normalize(vec3((uv-.5)*vec2(.50,.34)+vec2(groove,-groove)+emboss,1.0));
  float broad=pow(max(dot(N,H),0.0),52.0);
  float fresnel=.08+.6*pow(1.0-max(dot(N,V),0.0),4.0);
  float phase=dot(H.xy,vec2(3.6,2.8))+dot(uv,vec2(.26,.11))+.13*u_pattern;
  vec3 film=mix(u_tint,interference(phase),.48);
  vec2 grid=uv*vec2(130.0,195.0);
  vec2 cell=floor(grid), r=random2(cell);
  vec2 point=fract(grid)-(.18+.64*random2(cell+17.2));
  float flake=1.0-smoothstep(.18,.44,length(point));
  vec3 micro=normalize(vec3((r-.5)*1.35,1.0));
  float flash=pow(max(dot(micro,H),0.0),245.0)*flake;
  // A second, rarer flake population makes isolated white/spectral pinpricks.
  vec2 coarse=uv*vec2(61.0,91.5), cr=random2(floor(coarse)+95.3);
  vec3 CN=normalize(vec3((cr-.5)*.92,1.0));
  vec2 dp=fract(coarse)-(.15+.7*cr);
  float pin=1.0-smoothstep(.025,.16,length(dp));
  float rays=pow(max(0.0,1.0-abs(dp.x)*20.0),4.0)*(1.0-smoothstep(.03,.42,abs(dp.y)))
           +pow(max(0.0,1.0-abs(dp.y)*20.0),4.0)*(1.0-smoothstep(.03,.42,abs(dp.x)));
  float star=pow(max(dot(CN,H),0.0),480.0)*(pin+rays*.33);
  vec3 sparkle=mix(vec3(1.0,.94,.78),interference(dot(r,vec2(1.0,2.0))+phase),.36);
  float paper=random2(cell+4.9).x;
  float face=(.025+.21*broad+.09*fresnel)*(.48+.52*paper);
  float alpha=clamp(face+flash*1.18+star*1.35,0.0,.92);
  vec3 colour=mix(film*.58,sparkle,clamp(flash*2.3+star,0.0,1.0));
  // Keep live typography and cost/edition marks free of the finish overlay.
  alpha*=1.0-smoothstep(max(.12,u_text-.09),u_text,uv.y);
  alpha*=smoothstep(.0,.014,uv.x)*smoothstep(.0,.014,1.0-uv.x);
  alpha*=1.0-(1.0-smoothstep(.09,.19,uv.y))*smoothstep(.68,.83,uv.x)*.85;
  gl_FragColor=vec4(colour*alpha,alpha);
}`;
const TINTS = [[.73,.89,.95],[1,.66,.31],[.76,.56,1],[.65,.8,.97],[.48,.94,.72],[1,.86,.46]];

/** One shared WebGL context for the archive/inspector experiment. Gameplay
 * hand, board and flights are deliberately matte pending finish redesign. No 24-context
 * thumbnail trap, no per-frame texture readback, no destructive image masks. */
export class FoilRenderer {
  private canvas=document.createElement("canvas");
  private gl: WebGLRenderingContext | null;
  private program: WebGLProgram | null=null;
  private buffer: WebGLBuffer | null=null;
  private uniforms: Record<string,WebGLUniformLocation|null>={};
  private abort=new AbortController();
  private raf=0;
  private last=0;
  private lastSignature="";
  private prefs=readPreferences();
  private pointer={x:-1,y:-1};
  private disposed=false;
  private draws=0;
  constructor() {
    this.canvas.id="foilCanvas"; this.canvas.className="foil-canvas";
    this.canvas.setAttribute("aria-hidden","true"); this.canvas.inert=true;
    this.gl=this.canvas.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,powerPreference:"low-power"});
    document.body.appendChild(this.canvas);
    if (!this.gl || !this.initialize()) { this.canvas.dataset.status="unavailable"; document.documentElement.classList.add("foil-unavailable"); return; }
    const signal=this.abort.signal;
    window.addEventListener("pointermove",e=>{this.pointer={x:e.clientX,y:e.clientY};},{signal,passive:true});
    window.addEventListener("blur",()=>{this.pointer={x:-1,y:-1};},{signal});
    window.addEventListener("lacurada:preferences",()=>{this.prefs=readPreferences();this.lastSignature="";},{signal});
    this.canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();this.canvas.dataset.status="lost";this.canvas.dataset.rendered="0";document.documentElement.classList.add("foil-unavailable");},{signal});
    this.canvas.addEventListener("webglcontextrestored",()=>{if(!this.initialize()){this.canvas.dataset.status="unavailable";document.documentElement.classList.add("foil-unavailable");}this.lastSignature="";},{signal});
    this.raf=requestAnimationFrame(this.render);
  }
  private initialize(): boolean {
    const gl=this.gl!;
    const shader=(type:number,source:string) => {
      const s=gl.createShader(type)!; gl.shaderSource(s,source); gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) { console.warn("[LACURADA] Foil shader:",gl.getShaderInfoLog(s)); gl.deleteShader(s); return null; } return s;
    };
    const vs=shader(gl.VERTEX_SHADER,FOIL_VERTEX), fs=shader(gl.FRAGMENT_SHADER,FOIL_FRAGMENT);
    if (!vs || !fs) return false;
    const p=gl.createProgram()!; gl.attachShader(p,vs); gl.attachShader(p,fs); gl.linkProgram(p); gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) { console.warn("[LACURADA] Foil link:",gl.getProgramInfoLog(p)); gl.deleteProgram(p); return false; }
    this.program=p; gl.useProgram(p);
    this.buffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,1,1,0,0,1,1,0,1]),gl.STATIC_DRAW);
    const a=gl.getAttribLocation(p,"a_uv"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    for (const name of ["quad","resolution","view","light","tint","seed","pattern","text","time"]) this.uniforms[name]=gl.getUniformLocation(p,`u_${name}`);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0,0,0,0);
    this.canvas.dataset.status="ready"; document.documentElement.classList.remove("foil-unavailable"); return true;
  }
  private render=(now:number): void => {
    if (this.disposed) return;
    this.raf=requestAnimationFrame(this.render);
    const prefs=this.prefs, interval=prefs.quality==="balanced" ? 83 : 42;
    if (document.hidden || now-this.last<interval || this.canvas.dataset.status!=="ready") return;
    this.last=now;
    const root=document.querySelector<HTMLDialogElement>("dialog[open]") ?? document.body;
    if (this.canvas.parentElement!==root) { root.appendChild(this.canvas); this.lastSignature=""; }
    const rootClip=root===document.body ? {left:0,top:0,right:innerWidth,bottom:innerHeight} : root.getBoundingClientRect();
    const surfaces=[...root.querySelectorAll<HTMLElement>(".foil-surface")].filter(n=>!n.closest(".card-flight-back, .art-only, .hand, .lane-board, .card-flight, .visit-gifts, .collection-grid"));
    const draws: {quad:Quad;view:number[];light:number[];text:number;seed:number;variant:number;clip:{left:number;top:number;right:number;bottom:number}}[]=[];
    for (const surface of surfaces) {
      const rect=surface.getBoundingClientRect();
      if (rect.width<8 || rect.height<8 || !surface.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue;
      // The coating must obey the same scroll/zoom viewport as the ink. A
      // shared top-level canvas does not inherit the hand's overflow clipping.
      const viewport=surface.closest<HTMLElement>(".hand, .card-turntable")?.getBoundingClientRect() ?? rootClip;
      const clip={left:Math.max(0,rootClip.left,viewport.left),top:Math.max(0,rootClip.top,viewport.top),right:Math.min(innerWidth,rootClip.right,viewport.right),bottom:Math.min(innerHeight,rootClip.bottom,viewport.bottom)};
      if (clip.right<=clip.left || clip.bottom<=clip.top || rect.right<clip.left || rect.left>clip.right || rect.bottom<clip.top || rect.top>clip.bottom) continue;
      const corners=[...surface.children] as HTMLElement[];
      if (corners.length!==4) continue;
      const quad=corners.map(c=>{const r=c.getBoundingClientRect();return {x:r.left,y:r.top};}) as Quad;
      const [a,b,c]=quad;
      if ((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)<2) continue; // back-facing card
      const card=surface.closest<HTMLElement>(".hcard")!, object=surface.closest<HTMLElement>(".card-object");
      const hover=this.pointer.x>=rect.left && this.pointer.x<=rect.right && this.pointer.y>=rect.top && this.pointer.y<=rect.bottom;
      const ry=object ? Number(object.dataset.ry)*Math.PI/180 : hover ? (this.pointer.x-(rect.left+rect.width/2))/rect.width*.34 : .06;
      const rx=object ? Number(object.dataset.rx)*Math.PI/180 : hover ? -(this.pointer.y-(rect.top+rect.height/2))/rect.height*.26 : -.06;
      const rotate=(x:number,y:number,z:number) => {
        const yy=y*Math.cos(rx)+z*Math.sin(rx), zz=-y*Math.sin(rx)+z*Math.cos(rx);
        return [x*Math.cos(ry)-zz*Math.sin(ry),yy,x*Math.sin(ry)+zz*Math.cos(ry)];
      };
      const drift=prefs.reducedMotion ? 0 : Math.sin(now*.00022)*.065;
      const copy=card.querySelector<HTMLElement>(".card-copy")!, leaf=card.querySelector<HTMLElement>(".card-leaf")!;
      draws.push({quad,clip,view:rotate(0,0,1),light:rotate(.35+drift,-.25,1.2),text:Math.max(.2,copy.offsetTop/Math.max(1,leaf.clientHeight)),seed:Number(surface.dataset.seed),variant:Number(surface.dataset.variant)});
    }
    const canvasRect=this.canvas.getBoundingClientRect();
    const signature=JSON.stringify([innerWidth,innerHeight,canvasRect.left,canvasRect.top,draws.map(d=>[d.quad,d.view,d.light,d.text,d.seed,d.clip])]);
    if (signature===this.lastSignature) return; this.lastSignature=signature;
    const gl=this.gl!, ratio=Math.min(devicePixelRatio||1,prefs.quality==="balanced"?1:1.3);
    const w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio);
    if (this.canvas.width!==w || this.canvas.height!==h) { this.canvas.width=w;this.canvas.height=h; }
    gl.viewport(0,0,w,h); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(this.program);
    gl.enable(gl.SCISSOR_TEST);
    gl.uniform2f(this.uniforms.resolution,innerWidth,innerHeight);
    for (const d of draws) {
      const sx=Math.max(0,d.clip.left-canvasRect.left), sy=Math.max(0,d.clip.top-canvasRect.top);
      const sr=Math.min(innerWidth,d.clip.right-canvasRect.left), sb=Math.min(innerHeight,d.clip.bottom-canvasRect.top);
      gl.scissor(Math.round(sx*ratio),Math.round((innerHeight-sb)*ratio),Math.max(0,Math.round((sr-sx)*ratio)),Math.max(0,Math.round((sb-sy)*ratio)));
      const local=d.quad.map(p=>({x:p.x-canvasRect.left,y:p.y-canvasRect.top})) as Quad;
      const m=projectiveMatrix(1,1,local);
      gl.uniformMatrix3fv(this.uniforms.quad,false,new Float32Array([m[0],m[1],m[3],m[4],m[5],m[7],m[12],m[13],1]));
      gl.uniform3fv(this.uniforms.view,d.view); gl.uniform3fv(this.uniforms.light,d.light); gl.uniform3fv(this.uniforms.tint,TINTS[d.variant]);
      gl.uniform1f(this.uniforms.seed,d.seed); gl.uniform1f(this.uniforms.pattern,d.variant*.79+.2); gl.uniform1f(this.uniforms.text,d.text); gl.uniform1f(this.uniforms.time,prefs.reducedMotion?0:now/1000);
      gl.drawArrays(gl.TRIANGLES,0,6);
    }
    this.canvas.dataset.rendered=String(draws.length); this.canvas.dataset.frames=String(++this.draws);
  };
  dispose(): void {
    this.disposed=true; cancelAnimationFrame(this.raf); this.abort.abort();
    if (this.gl) { this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program);this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
    this.canvas.remove();
  }
}
