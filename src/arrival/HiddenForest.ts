import type {Scene} from '@babylonjs/core/scene';
import type {Mesh} from '@babylonjs/core/Meshes/mesh';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {Effect} from '@babylonjs/core/Materials/effect';
import {Batch,CellSet,LightField} from './vendor/ForestBatch.js';
import {bough,trunk,groundRoot,cards,boulder,mushroom} from './vendor/ForestGeometry.js';
import {ApproachMaterials,makeCanvasTexture} from './ApproachMaterials';
import {groundHeight,valueNoise} from './approachPlan';
import {beam} from './Cottage';
const TAU=Math.PI*2,GOLD=2.399963;
function random(seed:number){let a=seed>>>0;return()=>{a+=0x6d2b79f5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
export class HiddenForest {
  readonly meshes:Mesh[]=[];
  readonly portal:ShaderMaterial;
  constructor(scene:Scene,mats:ApproachMaterials){
    const rng=random(71973),lights=new LightField();lights.addWarm(0,1.5,-7,8,2.2);
    const bark=mats.surface('Forest bark · original CastleMage old growth',mats.texture('forest_oldbark.avif'),[.93,.89,.90]);
    const foliage=mats.surface('Forest foliage · drooping CastleMage boughs',mats.texture('forest_bough.webp'),[1.04,1.12,.93],{leaf:true,cut:.39});
    const amberLeaves=makeCanvasTexture(scene,'Painted copper and gold beech leaves in a paired bough atlas',512,(c,n)=>{
      c.clearRect(0,0,n,n);for(let half=0;half<2;half++){
        const ox=half*n/2;c.strokeStyle='#685435';c.lineWidth=4;c.beginPath();c.moveTo(ox+n/4,8);c.bezierCurveTo(ox+n/4-8,170,ox+n/4+6,320,ox+n/4,490);c.stroke();
        for(let i=0;i<92;i++){const y=24+rng()*445,x=ox+n/4+(rng()-.5)*Math.sin(y/n*Math.PI)*225;c.save();c.translate(x,y);c.rotate((rng()-.5)*2);c.fillStyle=['#b7a64e','#938443','#c4a554','#727c43','#c9af63'][i%5];c.beginPath();c.ellipse(0,0,7+rng()*12,5+rng()*6,0,0,TAU);c.fill();c.strokeStyle='#e7c77955';c.lineWidth=.8;c.beginPath();c.moveTo(-11,0);c.lineTo(11,0);c.stroke();c.restore();}
      }
    });
    const beech=mats.surface('Forest foliage · copper beech in the held sunset',amberLeaves,[1.08,.97,.76],{leaf:true,cut:.42});
    const fern=mats.surface('Forest foliage · original fern fronds',mats.texture('forest_frond.webp'),[.95,1.13,.83],{leaf:true,cut:.45});
    const sedge=mats.surface('Forest foliage · sedges, groundcover and a soft wooded boundary',mats.texture('forest_sedge.webp'),[.93,1.12,.87],{leaf:true,cut:.45});
    const stone=mats.surface('Forest · Alый Предел stone flags, softened by lichen',mats.texture('dusk_flags.avif'),[.98,1,.91]);
    const ground=mats.surface('Forest · original damp leaf litter',mats.texture('forest_litter.avif'),[.94,1.06,.86]);
    const soil=mats.surface('Forest · CastleMage moss along the single unbroken path',mats.texture('necro_grave_moss.avif'),[.91,1,.75]);
    const fungi=mats.surface('Forest · tiny red caps with pale stems',mats.texture('forest_shelf.avif'),[1.2,1.08,.87]);
    const groundBatch=new Batch();
    groundBatch.skin(100,86,(i,j)=>{const x=-38+j/86*76,z=-39+i/100*72,path=Math.abs(x)<1.65;return{p:[x,Math.abs(x)<6.95 && z<-8.4 && z>-24.3?-3.3:groundHeight(x,z)-.035,z],uv:[x*.3,z*.3],ao:.80+valueNoise(x,z)*.20,tint:path?[.63,.64,.50]:[.73,.99,.68],moss:path?0:.25};},()=>[0,1,0]);
    const terrain=groundBatch.toMesh('A continuous forest floor; no side trails, ruins or landmarks',scene,ground);if(terrain)this.meshes.push(terrain);
    const bank=new Batch();
    for(const side of[-1,1])bank.skin(58,12,(i,j)=>{const z=-5+i/58*31,x=side*(1.48+j/12*5+.26*valueNoise(z*.8,side));return{p:[x,groundHeight(x,z)-.018,z],uv:[x*.23,z*.23],ao:.82,tint:[.78,.98,.74],moss:.3};},()=>[0,1,0]);
    const banks=bank.toMesh('Moss shoulders frame the single straight walking ribbon',scene,soil);if(banks)this.meshes.push(banks);
    // Weathered flags keep a straight route while their individual edges are irregular.
    const flags=new Batch();
    for(let i=0;i<42;i++){
      const z=17.8-i*.59;
      if(z<-6.5)break;
      for(let side=0;side<2;side++){
        const x=(side?1:-1)*(.40+(rng()-.5)*.045),w=.76+rng()*.08,d=.50+rng()*.07,y=groundHeight(x,z)+.025;
        flags.set({tint:[.78+rng()*.22,.80+rng()*.18,.71+rng()*.17]});
        const pts=[[-w*.48,-d*.47],[w*.41,-d*.5],[w*.5,-d*.31],[w*.47,d*.43],[-w*.43,d*.50],[-w*.52,d*.25]];
        for(let k=0;k<pts.length;k++){
          const a=pts[k],b=pts[(k+1)%pts.length];flags.tri([x,y,z],[x+a[0],y,z+a[1]],[x+b[0],y,z+b[1]],[0,1,0],[[.5,.5],[a[0]+.5,a[1]+.5],[b[0]+.5,b[1]+.5]]);
          flags.quad([x+a[0],y-.06,z+a[1]],[x+b[0],y-.06,z+b[1]],[x+b[0],y,z+b[1]],[x+a[0],y,z+a[1]],[a[0]+b[0],0,a[1]+b[1]],[[0,0],[1,0],[1,.1],[0,.1]]);
        }
      }
    }
    const paving=flags.toMesh('Hand-laid approach — straight, chipped stone, moss in the joints',scene,stone);if(paving)this.meshes.push(paving);
    const woodCells=new CellSet(14,-42,-42),leafCells=new CellSet(14,-42,-42),beechCells=new CellSet(14,-42,-42),fernCells=new CellSet(12,-36,-36),sedgeCells=new CellSet(12,-36,-36);
    const positions:number[][]=[[-4.7,10.5],[5.1,7.3],[-8.3,-1.5],[8.5,-2.8],[-8.4,20.1],[8.1,19.2],[-11.7,-12],[11,-12],[-8.8,-23.5],[9.4,-24.5]];
    for(let i=0;i<105;i++){
      const x=(rng()<.5?-1:1)*(7+rng()*26),z=-34+rng()*64;
      if(z<-5 && Math.abs(x)<9 || positions.some(p=>Math.hypot(p[0]-x,p[1]-z)<3.5))continue;positions.push([x,z]);
    }
    for(const[index,[x,z]]of positions.entries()){
      const close=Math.abs(x)<9,deciduous=(index%4===1 || index===3),H=close?15+rng()*8:13+rng()*15,R=close?.57+rng()*.35:.30+rng()*.43,y=groundHeight(x,z),yaw=rng()*TAU,bend=[(rng()-.5)*.055,(rng()-.5)*.055];
      const bk=woodCells.at(x,z).set({tint:deciduous?[1.11,1.02,.87]:[.92,.99,.97]}),lobes=Array.from({length:5},(_,i)=>yaw+i*TAU/5);
      const tr=trunk(bk,{x,y,z,R,H,sides:close?11:7,heights:[-.25,0,.25,.7,1.6,3.0,5.5,9,H*.8,H],lobes,lobeAmp:.55,flare:.52,bend,uRep:3,aoFn:(_a:number,h:number)=>.44+.56*Math.min(1,h/3),mossFn:(_a:number,h:number)=>.52*Math.exp(-Math.max(0,h)*.45)});
      if(close)for(const a of lobes)groundRoot(bk,x,y+.12,z,a,R*.85,R*(3.1+rng()*2.4),R*.3,rng,{segs:6,sides:7});
      const leaf=(deciduous?beechCells:leafCells).at(x,z),n=close?68:30,crown=H*(close?.43:deciduous?.32:.29),L=deciduous?4.7:4.0;
      for(let i=0;i<n;i++){
        const q=(i+rng()*.6)/n,h=crown+(H-crown)*q,a=yaw+i*GOLD,len=(.65+Math.pow(1-q,.70)*L)*(.72+rng()*.4),[cx,cz]=tr.centre(h);
        bough(leaf,[cx,y+h,cz],a,len,len*(deciduous?1.12:.94),{rise:deciduous?.20:.06,droop:deciduous?.16:.46,lift:.14,curtain:deciduous?0:.24,rows:len>2.5?3:2,spray:deciduous?1:i%4===0?1:0,shade:.84+rng()*.33,ao:.53+.47*q,sway:.12+.18*q,tint:deciduous?[1.13,1.02,.78]:[.89,1.04,.98]});
        if(close && i%9===0){const end=[cx+Math.cos(a)*len*.66,y+h+len*.02,cz+Math.sin(a)*len*.66];bk.set({tint:[.82,.85,.78]});bk.tube([[cx,y+h,cz],end],[R*.15,.025],{sides:5});}
      }
    }
    const stones=new Batch(),mushrooms=new Batch();
    for(let i=0;i<380;i++){
      const x=(rng()<.5?-1:1)*(1.95+rng()*7.4),z=-5.8+rng()*31.2,y=groundHeight(x,z);
      if(i%5===0){const h=.22+rng()*.37;mushroom(mushrooms,x,y,z,h,h*.64,rng,{cap:[1.3,.48,.23],stem:[1.12,1.1,.86]});}
      if(i%6===0){stones.set({tint:[.82,.95,.79],moss:.35});boulder(stones,x,y,z,.3+rng()*.5,rng()*TAU,rng()*51,{detail:1,flat:.45});}
      if(i%2===0)cards(fernCells.at(x,z),x,y,z,.6+rng()*.45,.4+rng()*.5,3,rng()*TAU,[.01,.01,.99,.99],{sway:.10,ao:.80,tint:[.92,1.05,.81],foot:.2});
      else cards(sedgeCells.at(x,z),x,y,z,.6+rng()*.6,.35+rng()*.6,3,rng()*TAU,[.01,.01,.99,.99],{sway:.17,ao:.76,tint:[.88,.96,.69],foot:.3});
    }
    // The reference's red-cap scale is echoed by two sculpted near-path clusters.
    for(const[x,z,s]of[[-3.2,2.0,.85],[3.4,10.5,.67],[-2.7,-4,.49]])mushroom(mushrooms,x,groundHeight(x,z),z,s,s*.75,rng,{cap:[1.27,.40,.18],stem:[1.2,1.12,.87]});
    for(const[b,name,m]of[[stones,'Lichen stones at the path shoulder',stone],[mushrooms,'Sculpted toadstools at Morana’s doorstep',fungi]] as const){const mesh=b.toMesh(name,scene,m);if(mesh)this.meshes.push(mesh);}
    this.meshes.push(...woodCells.toMeshes('Forest roots, fluted trunks and branches',scene,bark),...leafCells.toMeshes('Forest drooping boughs',scene,foliage),...beechCells.toMeshes('Forest copper beech crowns',scene,beech),...fernCells.toMeshes('Forest fern cells',scene,fern),...sedgeCells.toMeshes('Forest groundcover cells',scene,sedge));
    // Huge sky bowl: no flat backdrop plane and no visible edge to the clearing.
    const sky=new Batch();sky.skin(24,56,(i,j)=>{const a=j/56*TAU,t=i/24*Math.PI;return{p:[Math.cos(a)*Math.sin(t)*180,Math.cos(t)*180,Math.sin(a)*Math.sin(t)*180],uv:[j/56,i/24]};},p=>p.map(v=>-v),{wrap:true});
    const dome=sky.toMesh('The held sunset over the hidden clearing',scene,mats.sky);if(dome){dome.infiniteDistance=true;dome.alwaysSelectAsActiveMesh=true;this.meshes.push(dome);}
    this.portal=this.buildPortal(scene,mats);
    scene.metadata={...scene.metadata,approach:{forestSource:'CastleMage@2aaa61c',ruins:false,sideLandmarks:false,singlePath:true,trees:positions.length,portalDecorative:true}};
  }
  private buildPortal(scene:Scene,mats:ApproachMaterials):ShaderMaterial {
    const arch=new Batch(),metal=new Batch();
    const stoneFrame=mats.surface('Weathered deep stone of the isolated threshold',mats.texture('dusk_blocks.avif'),[.63,.66,.77]);
    for(let i=0;i<29;i++){
      const a=(i+.018)/29*TAU,c=(i+.982)/29*TAU,at=(q:number,r:number,z:number)=>[Math.cos(q)*r,2.36+Math.sin(q)*r,z];
      const radius=1.78+Math.sin(i*2.3)*.018,outer=radius+.28;
      arch.set({tint:[.76+(i%3)*.07,.80,.87],ao:.91});
      const uv=[[0,0],[1,0],[1,1],[0,1]],mid=(a+c)/2;
      arch.quad(at(a,radius,19.77),at(c,radius,19.77),at(c,outer,19.77),at(a,outer,19.77),[0,0,-1],uv);
      arch.quad(at(c,radius,20.17),at(a,radius,20.17),at(a,outer,20.17),at(c,outer,20.17),[0,0,1],uv);
      arch.quad(at(a,outer,19.77),at(c,outer,19.77),at(c,outer,20.17),at(a,outer,20.17),[Math.cos(mid),Math.sin(mid),0],uv);
      arch.quad(at(c,radius,19.77),at(a,radius,19.77),at(a,radius,20.17),at(c,radius,20.17),[-Math.cos(mid),-Math.sin(mid),0],uv);
      for(const[q,sign]of[[a,-1],[c,1]])arch.quad(at(q,radius,19.77),at(q,outer,19.77),at(q,outer,20.17),at(q,radius,20.17),[-Math.sin(q)*sign,Math.cos(q)*sign,0],uv);
      // Each mark is cut along the face, not a spoke protruding from the ring.
      const P=(t:number,r:number)=>[Math.cos(mid)*(radius+.14+r)-Math.sin(mid)*t,2.36+Math.sin(mid)*(radius+.14+r)+Math.cos(mid)*t,19.755];
      const glyph=i%3===0?[[-.045,-.075],[0,.075],[.045,-.075]]:i%3===1?[[-.047,.055],[.047,.055],[-.035,-.065],[.047,-.065]]:[[-.04,0],[0,.073],[.04,0],[0,-.073],[-.04,0]];
      for(let j=1;j<glyph.length;j++)beam(metal,P(...glyph[j-1] as [number,number]),P(...glyph[j] as [number,number]),.010,.008);
    }
    for(let i=0;i<2;i++)arch.box([0,.07+i*.095,19.98],[2.1-i*.12,.08,.43-i*.05],[[1,0,0],[0,1,0],[0,0,1]],1.4,{bottom:true});
    const frame=arch.toMesh('A deep carved closed threshold — decoration behind the player',scene,stoneFrame);if(frame)this.meshes.push(frame);
    const rune=mats.surface('Quiet violet inlaid glyphs',mats.textures.get('dusk_flags.avif')!,[.75,.53,1.05],{emission:.42});
    const glyphs=metal.toMesh('Etched dormant marks around the portal',scene,rune);if(glyphs)this.meshes.push(glyphs);
    Effect.ShadersStore.moranaPortalVertexShader=`precision highp float;attribute vec3 position;attribute vec2 uv;uniform mat4 worldViewProjection;varying vec2 vUV;void main(){vUV=uv;gl_Position=worldViewProjection*vec4(position,1.);}`;
    Effect.ShadersStore.moranaPortalFragmentShader=`precision highp float;varying vec2 vUV;uniform float uTime;void main(){vec2 q=vUV*2.-1.;float r=length(q);float a=atan(q.y,q.x);float n=sin(a*4.+r*17.-uTime*.18)*sin(q.x*5.-q.y*4.+uTime*.08);vec3 c=mix(vec3(.025,.027,.065),vec3(.17,.12,.27),n*.5+.5);c+=vec3(.28,.16,.38)*pow(r,6.);c+=vec3(.10,.14,.22)*pow(max(0.,1.-abs(q.x+.2*sin(q.y*5.+uTime*.1))*2.),6.);gl_FragColor=vec4(c,1.);}`;
    const m=new ShaderMaterial('A still portal, not a destination or level exit',scene,'moranaPortal',{attributes:['position','uv'],uniforms:['worldViewProjection','uTime']});m.backFaceCulling=false;m.setFloat('uTime',0);
    const veil=new Batch();for(let i=0;i<60;i++){const a=i/60*TAU,c=(i+1)/60*TAU;veil.tri([0,2.36,19.97],[Math.cos(a)*1.78,2.36+Math.sin(a)*1.78,19.97],[Math.cos(c)*1.78,2.36+Math.sin(c)*1.78,19.97],[0,0,-1],[[.5,.5],[.5+Math.cos(a)*.5,.5+Math.sin(a)*.5],[.5+Math.cos(c)*.5,.5+Math.sin(c)*.5]]);}
    const sheet=veil.toMesh('Opaque decorated portal behind the approach',scene,m);if(sheet)this.meshes.push(sheet);return m;
  }
}
