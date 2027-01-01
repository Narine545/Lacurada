import {Engine} from '@babylonjs/core/Engines/engine';
import {Scene} from '@babylonjs/core/scene';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Color4} from '@babylonjs/core/Maths/math.color';
import {PostProcess} from '@babylonjs/core/PostProcesses/postProcess';
import {Effect} from '@babylonjs/core/Materials/effect';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {ApproachMaterials} from './ApproachMaterials';
import {HiddenForest} from './HiddenForest';
import {Cottage} from './Cottage';
import {DungeonSynth} from '../audio/DungeonSynth';
import {readPreferences} from '../preferences';
import {readSoundMix,type SoundMix} from '../audio/soundMix';
import {areaAt,houseLocal,EYE_HEIGHT,floorHeight,freshWalk,moveVisitor,nearestTarget,readWalk,saveWalk,TARGETS,WALK_SPEED,type WalkState} from './approachPlan';
import {bindWalkGraphics,readWalkGraphics,saveWalkGraphics,walkGraphicsControls,WALK_GRAPHICS_EVENT,WALK_PRESETS,type WalkGraphics} from './walkGraphics';

Effect.ShadersStore.moranaWalkPrintFragmentShader=`precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform vec2 uSize;uniform vec4 uPrint;
float bayer2(vec2 p){p=mod(p,2.);return 2.*p.x+3.*p.y-4.*p.x*p.y;}
void main(){vec3 c=texture2D(textureSampler,vUV).rgb;vec2 pixel=floor(vUV*uSize);float ordered=(4.*bayer2(pixel)+bayer2(floor(pixel*.5))+.5)/16.-.5;
c=floor(c*uPrint.x+ordered*uPrint.y+.5)/uPrint.x;c*=1.-uPrint.z*(.5+.5*cos(pixel.y*3.1415926));gl_FragColor=vec4(c,1.);}`;
export interface ApproachActions {menu():void;finished():void}
/** A disposable first-person arrival. It owns no card rules, album, dialogue
 * trail or CastleMage UI. The table is created/resumed only at the cellar foot. */
export class ApproachScene {
  readonly root:HTMLElement;
  readonly canvas:HTMLCanvasElement;
  readonly engine:Engine;
  readonly scene:Scene;
  readonly camera:FreeCamera;
  private value:WalkState;
  private materials:ApproachMaterials;
  private forest:HiddenForest;
  private house:Cottage;
  private abort=new AbortController();
  private observer:ResizeObserver;
  private sound=new DungeonSynth();
  private keys=new Set<string>();
  private paused=false;
  private disposed=false;
  private complete=false;
  private loaded=false;
  private last=0;
  private time=0;
  private walked=0;
  private saveClock=0;
  private doorMix=0;
  private cellarMix=0;
  private graphics=readWalkGraphics();
  private print:PostProcess|null=null;
  private pointer:{id:number;x:number;y:number;moved:number}|null=null;
  private toastUntil=0;
  private resolveReady:(()=>void)|null=null;
  private hint:HTMLElement;
  private interact:HTMLButtonElement;
  private settings:HTMLElement;
  get state():Readonly<WalkState>{return {...this.value};}
  constructor(private actions:ApproachActions,reset=false,pendingSeed?:number){
    this.value=reset?freshWalk(pendingSeed):readWalk();if(this.value.complete)this.value=freshWalk(pendingSeed);
    if(pendingSeed!==undefined)this.value.pendingSeed=pendingSeed>>>0;saveWalk(this.value);
    this.doorMix=this.value.door?1:0;this.cellarMix=this.value.cellar?1:0;
    this.root=document.createElement('section');this.root.id='shopApproach';this.root.className='shop-approach';this.root.dataset.area=areaAt(this.value.z,this.value.x);this.root.setAttribute('aria-label','Дорога к лавке Мораны');
    this.root.innerHTML=`<canvas id="approachCanvas" tabindex="0" aria-label="Лесная дорожка к дому Мораны. Портал позади. Идите вперёд к двери лавки."></canvas>
      <nav class="walk-top" aria-label="Прогулка"><button id="walkSound" title="Звук (M)" aria-label="Включить звук" aria-pressed="false">Звук</button><button id="walkGraphics" aria-expanded="false">Графика</button><button id="walkMenu">Меню</button></nav>
      <div class="walk-reticle" aria-hidden="true"></div><button id="walkInteract" class="walk-interact" hidden><kbd>E</kbd> <span></span></button>
      <p class="walk-hint" id="walkHint">WASD / стрелки — идти · потяни мышью — осмотреться · E — дверь</p>
      <p class="walk-whisper" id="walkWhisper" role="status" aria-live="polite"></p>
      <section id="walkGraphicsPanel" class="walk-settings" hidden aria-label="Графика прогулки"><button id="walkCloseGraphics" aria-label="Закрыть графику">×</button><h2>Свет за порогом</h2>${walkGraphicsControls()}<p>V — следующий пресет</p></section>
      <div class="walk-touch" aria-label="Движение"><button data-walk-key="KeyW" aria-label="Вперёд">↑</button><button data-walk-key="KeyA" aria-label="Шаг влево">←</button><button data-walk-key="KeyS" aria-label="Назад">↓</button><button data-walk-key="KeyD" aria-label="Шаг вправо">→</button></div>
      <div class="walk-loading" role="status"><span class="walk-loading-name">Лавка Мораны</span><span>Лес по ту сторону порога…</span><i></i></div>`;
    document.body.appendChild(this.root);document.body.classList.add('walking');
    this.canvas=this.root.querySelector('canvas')!;this.hint=this.root.querySelector('#walkHint')!;this.interact=this.root.querySelector('#walkInteract')!;this.settings=this.root.querySelector('#walkGraphicsPanel')!;
    this.engine=new Engine(this.canvas,true,{antialias:true,stencil:true,powerPreference:'high-performance'});this.scene=new Scene(this.engine);this.scene.clearColor=new Color4(.11,.13,.18,1);
    this.scene.skipPointerMovePicking=true;this.scene.skipPointerDownPicking=true;this.scene.skipPointerUpPicking=true;
    this.camera=new FreeCamera('First-person visitor — only the straight approach and shop are walkable',new Vector3(),this.scene);this.camera.minZ=.08;this.camera.maxZ=220;this.camera.fov=.98;this.applyPose(0);
    this.materials=new ApproachMaterials(this.scene);this.house=new Cottage(this.scene,this.materials);this.forest=new HiddenForest(this.scene,this.materials);
    this.sound.setMuted(true);this.sound.setLevels(readSoundMix());this.sound.intensity=.17;
    this.bind();this.applyGraphics();this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(this.canvas);
    this.last=performance.now();this.engine.runRenderLoop(this.render);
    if(import.meta.env.DEV)Object.assign(window,{__lacuradaApproach:this});
  }
  async ready():Promise<void>{
    await this.scene.whenReadyAsync();if(this.disposed)return;
    await new Promise<void>(resolve=>{this.resolveReady=resolve;});
    this.loaded=true;this.root.classList.add('walk-ready');this.root.querySelector('.walk-loading')?.remove();this.canvas.focus({preventScroll:true});
  }
  restart(pendingSeed?:number):void {this.value=freshWalk(pendingSeed);this.complete=false;this.doorMix=this.cellarMix=0;this.keys.clear();this.walked=0;saveWalk(this.value);this.applyPose(0);}
  private bind():void {
    const signal=this.abort.signal,$=(s:string)=>this.root.querySelector<HTMLElement>(s)!;
    $('#walkMenu').addEventListener('click',()=>{this.pause(true);this.actions.menu();},{signal});
    $('#walkSound').addEventListener('click',()=>this.toggleSound(),{signal});
    const settings=(open:boolean)=>{this.settings.hidden=!open;$('#walkGraphics').setAttribute('aria-expanded',String(open));this.keys.clear();if(!open)this.canvas.focus({preventScroll:true});};
    $('#walkGraphics').addEventListener('click',()=>settings(this.settings.hidden),{signal});$('#walkCloseGraphics').addEventListener('click',()=>settings(false),{signal});bindWalkGraphics(this.settings);
    this.interact.addEventListener('click',()=>this.use(),{signal});
    window.addEventListener(WALK_GRAPHICS_EVENT,((e:CustomEvent<WalkGraphics>)=>{this.graphics=e.detail;this.applyGraphics();}) as EventListener,{signal});
    window.addEventListener('keydown',e=>{
      if(this.paused || this.disposed || !this.loaded || this.complete || e.defaultPrevented)return;
      if(e.code==='Escape'){e.preventDefault();if(!this.settings.hidden)settings(false);else{this.pause(true);this.actions.menu();}return;}
      if((e.target as Element).closest('select,input'))return;
      if(!this.settings.hidden)return;
      if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'].includes(e.code)){e.preventDefault();this.keys.add(e.code);}
      if(e.repeat)return;
      if(e.code==='KeyE'){e.preventDefault();this.use();}
      if(e.code==='KeyM'){e.preventDefault();this.toggleSound();}
      if(e.code==='KeyV'){e.preventDefault();const i=WALK_PRESETS.findIndex(p=>p.id===this.graphics.preset);saveWalkGraphics({...this.graphics,preset:WALK_PRESETS[(i+1)%WALK_PRESETS.length].id});this.notify(WALK_PRESETS[(i+1)%WALK_PRESETS.length].label);}
    },{signal});
    window.addEventListener('keyup',e=>{this.keys.delete(e.code);if(this.loaded)saveWalk(this.value);},{signal});
    window.addEventListener('blur',()=>{this.keys.clear();saveWalk(this.value);},{signal});
    document.addEventListener('visibilitychange',()=>{this.last=performance.now();this.keys.clear();if(document.hidden){this.engine.stopRenderLoop();saveWalk(this.value);}else if(!this.paused && !this.disposed)this.engine.runRenderLoop(this.render);},{signal});
    this.canvas.addEventListener('pointerdown',e=>{if(this.paused || !this.loaded)return;this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY,moved:0};this.canvas.setPointerCapture(e.pointerId);this.canvas.focus({preventScroll:true});},{signal});
    this.canvas.addEventListener('pointermove',e=>{const p=this.pointer;if(!p || e.pointerId!==p.id)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.moved+=Math.abs(dx)+Math.abs(dy);p.x=e.clientX;p.y=e.clientY;this.value.yaw+=dx*.004;this.value.pitch=Math.max(-1.05,Math.min(.95,this.value.pitch+dy*.0035));},{signal});
    const up=(e:PointerEvent)=>{const p=this.pointer;if(p?.id!==e.pointerId)return;this.pointer=null;if(p.moved<5)this.use();saveWalk(this.value);};
    this.canvas.addEventListener('pointerup',up,{signal});this.canvas.addEventListener('pointercancel',()=>{this.pointer=null;},{signal});this.canvas.addEventListener('contextmenu',e=>e.preventDefault(),{signal});
    for(const b of this.root.querySelectorAll<HTMLElement>('[data-walk-key]')){
      b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);this.keys.add(b.dataset.walkKey!);},{signal});
      for(const name of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,()=>{this.keys.delete(b.dataset.walkKey!);saveWalk(this.value);},{signal});
    }
  }
  private toggleSound():void {this.sound.start();this.sound.setMuted(!this.sound.muted);const b=this.root.querySelector<HTMLButtonElement>('#walkSound')!;b.setAttribute('aria-pressed',String(!this.sound.muted));b.textContent=this.sound.muted?'Звук':'Звук вкл.';b.setAttribute('aria-label',this.sound.muted?'Включить звук':'Выключить звук');}
  private notify(text:string):void {this.root.querySelector('#walkWhisper')!.textContent=text;this.toastUntil=this.time+4;}
  private use():void {
    if(this.paused || this.complete || !this.loaded || !this.settings.hidden)return;
    const target=nearestTarget(this.value);
    if(target==='front-door'){this.value.door=true;this.sound.click();this.notify('Дома тихо. Тётя, должно быть, в подвале.');}
    else if(target==='stairs'){this.notify('Личные покои закрыты. Морана ждёт внизу.');}
    else if(target==='cellar-door'){this.value.cellar=true;this.sound.click();this.notify('Из подвала тянет теплом свечей.');}
    saveWalk(this.value);
  }
  private applyPose(bob:number):void {
    this.camera.position.set(this.value.x,floorHeight(this.value.x,this.value.z)+EYE_HEIGHT+bob,this.value.z);this.camera.rotation.set(this.value.pitch,this.value.yaw,0);
  }
  private render=():void=>{
    if(this.disposed || this.paused)return;
    const now=performance.now(),dt=Math.min(.12,Math.max(0,(now-this.last)/1000));this.last=now;this.time+=dt;
    const reduced=readPreferences().reducedMotion;
    this.doorMix+=(Number(this.value.door)-this.doorMix)*(reduced?1:1-Math.exp(-dt*5.3));this.cellarMix+=(Number(this.value.cellar)-this.cellarMix)*(reduced?1:1-Math.exp(-dt*5.3));
    this.house.doors.front.rotation.y=this.doorMix*1.43;this.house.doors.cellar.rotation.y=this.cellarMix*1.43;
    let moving=false;
    if(this.loaded && !this.complete && this.settings.hidden){
      const has=(...keys:string[])=>keys.some(k=>this.keys.has(k));
      const f=Number(has('KeyW','ArrowUp'))-Number(has('KeyS','ArrowDown')),s=Number(has('KeyD'))-Number(has('KeyA'));
      this.value.yaw+=(Number(has('ArrowRight'))-Number(has('ArrowLeft')))*dt*1.2;
      if(f || s){const l=Math.hypot(f,s),speed=WALK_SPEED*(has('ShiftLeft','ShiftRight')?1.4:1),dx=(Math.sin(this.value.yaw)*f+Math.cos(this.value.yaw)*s)/l*speed*dt,dz=(Math.cos(this.value.yaw)*f-Math.sin(this.value.yaw)*s)/l*speed*dt;
        const p=moveVisitor({...this.value,door:this.doorMix>.76,cellar:this.cellarMix>.76},dx,dz);moving=Math.hypot(p.x-this.value.x,p.z-this.value.z)>.001;Object.assign(this.value,p);if(moving)this.walked+=speed*dt;
      }
      const target=nearestTarget(this.value);this.interact.hidden=target===null;this.interact.querySelector('span')!.textContent=target?TARGETS[target].label:'';this.interact.dataset.target=target??'';
      this.root.dataset.area=areaAt(this.value.z,this.value.x);this.root.dataset.x=this.value.x.toFixed(2);this.root.dataset.z=this.value.z.toFixed(2);
      if(houseLocal(this.value.x,this.value.z).z<-22.76){this.complete=true;this.value.complete=true;saveWalk(this.value);this.keys.clear();this.actions.finished();return;}
    }
    this.hint.classList.toggle('walk-hint-away',this.walked>4 || this.time>18);
    if(this.time>this.toastUntil)this.root.querySelector('#walkWhisper')!.textContent='';
    this.applyPose(moving && !reduced?Math.sin(this.walked*4.2)*.011:0);
    this.materials.update(this.time,this.camera.position,this.graphics,reduced,areaAt(this.value.z,this.value.x)!=='forest');this.forest.portal.setFloat('uTime',reduced?0:this.time);
    this.scene.render();
    if(this.scene.isReady() && this.resolveReady){const resolve=this.resolveReady;this.resolveReady=null;resolve();}
    this.saveClock+=dt;if(this.saveClock>.6 && this.loaded){this.saveClock=0;saveWalk(this.value);}
  };
  private applyGraphics():void {
    const preset=WALK_PRESETS.find(p=>p.id===this.graphics.preset)!;
    this.print?.dispose(this.camera);this.print=null;
    if(preset.height){
      this.print=new PostProcess('CastleMage optical preset — approach ONLY','moranaWalkPrint',['uSize','uPrint'],null,1,this.camera,Texture.NEAREST_SAMPLINGMODE,this.engine,false);
      this.print.onApply=e=>{e.setFloat2('uSize',this.engine.getRenderWidth(),this.engine.getRenderHeight());e.setFloat4('uPrint',preset.colorSteps,preset.dither,preset.scanlines,preset.bloom);};
    }
    this.root.dataset.preset=preset.id;this.canvas.style.imageRendering=preset.height?'pixelated':'auto';this.resize();
    for(const select of this.root.querySelectorAll<HTMLSelectElement>('[data-walk-preset]'))select.value=preset.id;
  }
  private resize():void {const preset=WALK_PRESETS.find(p=>p.id===this.graphics.preset)!;const h=this.canvas.clientHeight||innerHeight,target=preset.height?Math.min(h,preset.height):Math.min(h,1080)*this.graphics.scale;this.engine.setHardwareScalingLevel(h/Math.max(180,target));this.engine.resize();}
  setMix(mix:SoundMix):void {this.sound.setLevels(mix);}
  pause(value:boolean):void {this.root.inert=value;this.paused=value;this.keys.clear();this.pointer=null;this.last=performance.now();saveWalk(this.value);if(value)this.engine.stopRenderLoop();else if(!document.hidden && !this.disposed){this.engine.runRenderLoop(this.render);this.canvas.focus({preventScroll:true});}}
  dispose():void {this.disposed=true;this.keys.clear();this.abort.abort();this.observer.disconnect();this.resolveReady?.();this.resolveReady=null;this.engine.stopRenderLoop();this.sound.dispose();this.print?.dispose();this.scene.dispose();this.engine.dispose();this.root.remove();document.body.classList.remove('walking');if(import.meta.env.DEV)delete(window as Window & {__lacuradaApproach?:ApproachScene}).__lacuradaApproach;}
}
