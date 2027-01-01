import type {Scene} from '@babylonjs/core/scene';
import type {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {cards,hanging} from './vendor/ForestGeometry.js';
import {Batch,LightField} from './vendor/ForestBatch.js';
import {ApproachMaterials,makeCanvasTexture} from './ApproachMaterials';
import {HOUSE,HOUSE_YAW,valueNoise} from './approachPlan';
const TAU=Math.PI*2,AXES=[[1,0,0],[0,1,0],[0,0,1]],UV=[[0,0],[1,0],[1,1],[0,1]];
export function beam(b:Batch,a:number[],c:number[],width:number,depth=width):void {
  const A=new Vector3(...a),C=new Vector3(...c),t=C.subtract(A).normalize();
  const r=Vector3.Cross(t,Math.abs(t.y)>.95?Vector3.Forward():Vector3.Up()).normalize(),u=Vector3.Cross(r,t).normalize();
  const q=[[-.4,-.5],[.4,-.5],[.5,-.4],[.5,.4],[.4,.5],[-.4,.5],[-.5,.4],[-.5,-.4]];
  const at=(p:Vector3,k:number)=>p.add(r.scale(q[k][0]*width)).add(u.scale(q[k][1]*depth)).asArray();
  for(let i=0;i<8;i++){const j=(i+1)%8,n=r.scale(q[i][0]+q[j][0]).add(u.scale(q[i][1]+q[j][1])).normalize().asArray();b.quad(at(A,i),at(C,i),at(C,j),at(A,j),n,[[0,0],[A.subtract(C).length()/1.5,0],[A.subtract(C).length()/1.5,1],[0,1]]);}
  for(const[p,sign]of[[A,-1],[C,1]] as const)for(let i=0;i<8;i++)b.tri(p.asArray(),at(p,i),at(p,(i+1)%8),t.scale(sign).asArray(),[[.5,.5],q[i],q[(i+1)%8]]);
}
function frontPanel(b:Batch,xy:number[][],z:number,thickness=.10):void {
  const center=[xy.reduce((n,p)=>n+p[0],0)/xy.length,xy.reduce((n,p)=>n+p[1],0)/xy.length];
  for(let i=0;i<xy.length;i++){
    const a=xy[i],c=xy[(i+1)%xy.length];
    for(const[Z,normal]of[[z,[0,0,1]],[z-thickness,[0,0,-1]]] as const)b.tri([center[0],center[1],Z],[a[0],a[1],Z],[c[0],c[1],Z],[...normal],[[center[0]*.42,center[1]*.42],[a[0]*.42,a[1]*.42],[c[0]*.42,c[1]*.42]]);
    b.quad([a[0],a[1],z],[a[0],a[1],z-thickness],[c[0],c[1],z-thickness],[c[0],c[1],z],[c[1]-a[1],a[0]-c[0],0],UV);
  }
}
const arch=(x:number,y:number,w:number,h:number)=>{const r=w/2,cy=y+h-r;return [[x-r,y],[x+r,y],...Array.from({length:19},(_,i)=>{const a=i/18*Math.PI;return[x+Math.cos(a)*r,cy+Math.sin(a)*r];})];};
const ring=(b:Batch,path:number[][],radius:number)=>b.tube(path,path.map(()=>radius),{sides:8,capStart:true,capEnd:true});
interface BuildStyle {wood:ShaderMaterial;stone:ShaderMaterial;plaster:ShaderMaterial;roof:ShaderMaterial;iron:ShaderMaterial;amber:ShaderMaterial;glass:ShaderMaterial;white:ShaderMaterial;book:ShaderMaterial[];jars:ShaderMaterial[];label:ShaderMaterial}
export class Cottage {
  readonly doors:{front:TransformNode;cellar:TransformNode};
  readonly meshes:Mesh[]=[];
  readonly root:TransformNode;
  private batches=new Map<ShaderMaterial,Batch>();
  readonly lights=new LightField();
  readonly style:BuildStyle;
  constructor(private scene:Scene,private mats:ApproachMaterials){
    this.root=new TransformNode('The house turns slightly across its straight approach',scene);
    this.root.rotation.y=HOUSE_YAW;this.root.position.set(-Math.sin(HOUSE_YAW)*HOUSE.front,0,HOUSE.front*(1-Math.cos(HOUSE_YAW)));
    const random=(n:number)=>valueNoise(n*1.731,51.17);
    const plain=makeCanvasTexture(scene,'Limewash with hairline age, not a smooth white box',512,(c,n)=>{
      c.fillStyle='#d8d1ac';c.fillRect(0,0,n,n);
      for(let i=0;i<22000;i++){const v=random(i);c.fillStyle=i%3?'#4053410b':'#ffffd810';c.fillRect(random(i+81)*n,random(i+19)*n,.4+v*3,.4+v*3);}
      c.strokeStyle='#4c514825';c.lineWidth=.6;for(let i=0;i<20;i++){const x=random(i+43)*n,y=random(i+111)*n;c.beginPath();c.moveTo(x,y);c.lineTo(x+5,y+20);c.lineTo(x+2,y+28);c.stroke();}
    });
    const roof=makeCanvasTexture(scene,'Old ochre fish-scale shingles, moss and hand-cut grain',256,(c,n)=>{
      c.fillStyle='#b58a3d';c.fillRect(0,0,n,n);for(let i=0;i<9000;i++){c.fillStyle=i%4?'#453a3016':'#f7d98829';c.fillRect(random(i+3)*n,random(i+34)*n,.4+random(i+101)*2,1+random(i+53)*5);}c.fillStyle='#384a3233';for(let i=0;i<80;i++){c.beginPath();c.ellipse(random(i+22)*n,random(i+12)*n,2+random(i+9)*6,2,0,0,TAU);c.fill();}
    });
    const white=makeCanvasTexture(scene,'Workshop neutral painted grain',64,c=>{c.fillStyle='#e5ddc9';c.fillRect(0,0,64,64);});
    const s=(name:string,file:string,tint:number[],o={})=>mats.surface(name,mats.texture(file),tint,o);
    this.style={wood:s('Smoked oak, worn edges and exposed joinery','wood_oak.avif',[.70,.53,.38]),stone:s('Alый Предел — patient cut masonry, moss at the foot','dusk_blocks.avif',[1.05,1.05,.94]),plaster:mats.surface('Warm old limewash of Morana’s house',plain,[1.09,1.05,.86]),roof:mats.surface('Ochre tiled roof — individual curved stock',roof,[1.13,.88,.52]),iron:mats.surface('Blackened forged iron, cold wear',white,[.14,.18,.18]),amber:mats.surface('Honeyed lamplight held in small panes',white,[1.45,.63,.18],{emission:.42}),glass:mats.surface('Dusk reflected in leaded blue glass',white,[.28,.46,.52],{emission:.08}),white:mats.surface('Ivory labels and crockery',white,[.82,.79,.67]),book:[],jars:[],label:null as unknown as ShaderMaterial};
    const titles=['ТРАВНИК','ПРИМЕТЫ','СНЫ И ЗНАКИ','ЗАПИСИ','О РАСТЕНИЯХ'];
    const colors=['#3e5145','#68352f','#50465a','#806039','#344651'];
    for(let index=0;index<5;index++){
      const leather=makeCanvasTexture(scene,`Embossed cloth spine · ${titles[index]}`,{width:256,height:768},(c,w,h)=>{
        c.fillStyle=colors[index];c.fillRect(0,0,w,h);
        for(let i=0;i<16000;i++){c.fillStyle=i%2?'#00000013':'#ffe6b00c';c.fillRect(random(i+index*83)*w,random(i+339)*h,1+(i%3),1);}
        c.strokeStyle='#bd9f5977';c.lineWidth=2;c.strokeRect(18,21,w-36,h-42);c.strokeRect(24,27,w-48,h-54);
        for(const y of[68,111,h-111,h-68]){c.fillStyle='#191e1b55';c.fillRect(11,y+3,w-22,9);c.strokeStyle='#ccb16a9c';c.beginPath();c.moveTo(13,y);c.lineTo(w-13,y);c.stroke();}
        c.save();c.translate(w/2,h/2);c.rotate(-Math.PI/2);c.fillStyle='#d4bd87c9';c.textAlign='center';c.textBaseline='middle';c.font='500 32px "Cormorant Garamond",serif';c.fillText(titles[index],0,0,h-300);c.restore();
        for(const y of[177,h-177]){c.strokeStyle='#ccb16a8f';c.beginPath();c.moveTo(w/2,y-24);c.lineTo(w/2+32,y);c.lineTo(w/2,y+24);c.lineTo(w/2-32,y);c.closePath();c.stroke();c.beginPath();c.arc(w/2,y,9,0,TAU);c.stroke();}
      });
      this.style.book.push(mats.surface(`Aged embossed volume ${index+1}`,leather,[.96,.96,.91]));
      const glaze=makeCanvasTexture(scene,`Mottled jar glaze ${index}`,128,(c,w)=>{c.fillStyle=['#6c7254','#896c4a','#64534b','#848169','#4b5b65'][index];c.fillRect(0,0,w,w);for(let i=0;i<5000;i++){c.fillStyle=i%2?'#fff5d813':'#191d2315';c.fillRect(random(i+15)*w,random(i+9)*w,1,1+(i%3));}});
      this.style.jars.push(mats.surface(`Salt-glazed herb jar ${index+1}`,glaze,[1,1,.93],{polish:.52}));
    }
    const labels=makeCanvasTexture(scene,'Handwritten paper labels — preserved herbs, no new game system',{width:1024,height:256},(c,w,h)=>{
      c.fillStyle='#ccc2a2';c.fillRect(0,0,w,h);
      for(let i=0;i<11000;i++){c.fillStyle=i%2?'#413e2611':'#fff0c51c';c.fillRect(random(i+23)*w,random(i+41)*h,1+(i%3),1);}
      for(let i=0;i<4;i++){
        const x=i*256;c.strokeStyle='#484a346a';c.lineWidth=2;c.strokeRect(x+12,13,232,230);c.fillStyle='#343b30';c.textAlign='center';c.font='500 36px "Cormorant Garamond",serif';c.fillText(['Шалфей','Чабрец','Мята','Полынь'][i],x+128,194,218);
        c.strokeStyle='#4a563f';c.lineWidth=3;c.beginPath();c.moveTo(x+128,145);c.bezierCurveTo(x+92,98,x+155,75,x+128,38);c.stroke();
        for(let k=0;k<5;k++){const X=x+128+(k%2?-1:1)*12,Y=62+k*15;c.save();c.translate(X,Y);c.rotate(k%2?-.7:.7);c.fillStyle='#586147c9';c.beginPath();c.ellipse(0,0,16,5,0,0,TAU);c.fill();c.restore();}
      }
    });
    this.style.label=mats.surface('Faded botanical ink on herb jar labels',labels,[.91,.88,.74]);
    this.exterior();this.interior();
    const front=this.door('Shop front door — arched oak stock',-.78,HOUSE.front+.02,1.56,2.56);
    const cellar=this.door('Cellar service door — below the counter',2.19,-17.94,1.52,2.48);
    this.doors={front,cellar};front.parent=this.root;cellar.parent=this.root;
    for(const[material,batch]of this.batches){
      for(let i=0;i<batch.n;i++){
        const x=batch.pos[i*3],y=batch.pos[i*3+1],z=batch.pos[i*3+2];
        const base=Math.min(1,Math.max(0,(y-.42)/.6));
        const corner=Math.min(Math.abs(Math.abs(x)-4.12),Math.abs(z+17.94));
        const shade=(.70+.30*base)*(.84+.16*Math.min(1,corner/.45));
        batch.aux[i*4]=Math.round(batch.aux[i*4]*shade);
        if(Math.abs(x)<4.13 && z<-8.86 && z>-18 && y<3.91)batch.aux[i*4+2]=255;
      }
      const mesh=batch.toMesh(`Cottage · ${material.name}`,scene,material,{lights:this.lights});if(mesh){mesh.metadata={...mesh.metadata,cottage:true};this.meshes.push(mesh);mesh.unfreezeWorldMatrix();mesh.doNotSyncBoundingInfo=false;mesh.parent=this.root;mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();}}
  }
  private b(m:ShaderMaterial):Batch {let b=this.batches.get(m);if(!b){b=new Batch();this.batches.set(m,b);}return b;}
  private block(m:ShaderMaterial,c:number[],size:number[],tint=[1,1,1]):void {this.b(m).set({tint});this.b(m).box(c,size.map(v=>v/2),AXES,1.2,{bottom:true});}
  private join(m:ShaderMaterial,a:number[],b:number[],w:number,d=w):void {beam(this.b(m).set({}),a,b,w,d);}
  private window(x:number,y:number,z:number,w:number,h:number,warm=false):void {
    const {wood,stone,amber,glass,iron}=this.style,p=arch(x,y,w,h);frontPanel(this.b(iron).set({tint:[.5,.5,.5]}),arch(x,y-.035,w+.22,h+.18),z+.025,.07);
    frontPanel(this.b(warm?amber:glass).set({}),p,z+.055,.045);ring(this.b(stone).set({}),p.concat([p[0]]).map(([a,b])=>[a,b,z+.10]),.085);
    this.join(wood,[x,y,z+.15],[x,y+h-.04,z+.15],.05);this.join(wood,[x-w/2,y+h*.48,z+.15],[x+w/2,y+h*.48,z+.15],.05);
    for(let k=-1;k<=1;k++)if(k)for(let j=0;j<3;j++){const a=x+k*w*.25,Y=y+.16+j*.32;this.join(iron,[a-.18,Y,z+.12],[a+.18,Y+.3,z+.12],.014);this.join(iron,[a+.18,Y,z+.12],[a-.18,Y+.3,z+.12],.014);}
    this.join(stone,[x-w*.64,y-.09,z+.08],[x+w*.64,y-.09,z+.08],.16,.30);
    if(warm)this.lights.addWarm(x,y+h*.55,z+.5,4,.9);
  }
  private exterior():void {
    const{wood,stone,plaster,roof,iron}=this.style;
    // A real doorway separates the side piers. No wall ever covers its aperture.
    this.block(plaster,[-2.52,2.25,-8.72],[3.4,3.6,.28]);this.block(plaster,[2.52,2.25,-8.72],[3.4,3.6,.28]);
    this.block(plaster,[0,3.82,-8.72],[1.72,1.56,.28]);
    this.block(plaster,[-4.27,2.2,-13.25],[.3,3.5,9.4]);this.block(plaster,[4.27,2.2,-13.25],[.3,3.5,9.4]);this.block(plaster,[0,2.2,-18.1],[8.5,3.5,.28]);
    for(const x of[-4.26,4.26])this.block(stone,[x,.68,-13.3],[.42,.72,9.6]);
    this.block(stone,[-2.62,.66,-8.5],[3.2,.72,.42]);this.block(stone,[2.62,.66,-8.5],[3.2,.72,.42]);
    const profile=[[0,9.8],[.65,9.42],[1.28,8.55],[1.95,7.2],[2.65,5.83],[3.5,4.73],[4.6,4.17]],roofY=(x:number)=>{
      for(let i=1;i<profile.length;i++)if(x<=profile[i][0]){const[a,b]=profile[i-1],[c,d]=profile[i];return b+(d-b)*(x-a)/(c-a);}return 4.17;
    };
    const gable=[[-4.35,3.9],[4.35,3.9],...profile.slice().reverse().map(([x,y])=>[x,y-.13]),...profile.slice(1).map(([x,y])=>[-x,y-.13])];
    frontPanel(this.b(plaster).set({}),gable,-8.66,.20);frontPanel(this.b(plaster).set({}),gable,-18.04,.20);
    for(const side of[-1,1]){
      const r=this.b(roof);
      r.skin(24,24,(i,j)=>{const x=i/24*4.6,z=-8.12-j/24*10.55;return{p:[x*side,roofY(x),z],uv:[j/6,i/7],ao:.8+i/24*.2};},()=>[side,.7,0]);
      // Hundreds of overlapping curved shingles have an actual rolled lower lip.
      for(let row=0;row<17;row++)for(let col=0;col<25;col++){
        const x0=row/17*4.6,x1=Math.min(4.67,(row+1.28)/17*4.6),z0=-8.02-col*.43-(row%2)*.20;
        const tint=.78+valueNoise(row*3.1,col*3.7)*.37;r.set({tint:[tint, tint*.99, tint*.91]});
        r.skin(3,2,(i,j)=>{const t=i/3,u=j/2,x=x0+(x1-x0)*t,z=z0-u*.445;return{p:[side*x,roofY(Math.min(x,4.6))+.035+Math.sin(u*Math.PI)*.022+(t>.8?.027:0),z],uv:[u,t],ao:.72+.28*t};},()=>[side,.7,0]);
      }
      ring(this.b(wood).set({}),profile.map(([x,y])=>[x*side,y+.015,-7.99]),.105);
      ring(this.b(wood).set({}),profile.map(([x,y])=>[x*side,y+.015,-18.75]),.105);
      this.join(wood,[side*4.6,4.17,-7.93],[side*4.6,4.17,-18.8],.19);
      for(const z of[-9.1,-11.3,-13.6,-16,-18]){this.join(wood,[side*4.17,3.51,z],[side*4.6,4.17,z],.13);}
    }
    this.join(roof,[0,9.88,-8.02],[0,9.88,-18.8],.24,.27);
    // Hand-rubbed verticals, collar beams and the gable's curved silhouette.
    for(const x of[-4.25,4.25])this.join(wood,[x,.7,-8.42],[x,4.2,-8.42],.19);
    this.join(wood,[-4.28,4.05,-8.4],[4.28,4.05,-8.4],.17);
    this.join(wood,[0,4.1,-8.4],[0,9.32,-8.4],.15);
    for(const x of[-3.15,-1.65,1.65,3.15])this.join(wood,[x,4.13,-8.42],[x,roofY(Math.abs(x))-.25,-8.42],.13);
    this.window(-2.5,1.36,-8.37,1.22,1.67,true);this.window(2.52,1.36,-8.37,1.22,1.67,true);
    this.window(-1.32,4.65,-8.36,.94,1.8,true);this.window(1.32,4.65,-8.36,.94,1.8,false);
    const round=Array.from({length:41},(_,i)=>{const a=i/40*TAU;return[Math.cos(a)*.48,7.74+Math.sin(a)*.48,-8.34];});
    ring(this.b(stone).set({}),round,.10);frontPanel(this.b(this.style.amber).set({}),round.slice(0,-1).map(p=>[p[0],p[1]]),-8.40,.04);
    this.join(iron,[-.43,7.74,-8.23],[.43,7.74,-8.23],.04);this.join(iron,[0,7.30,-8.23],[0,8.18,-8.23],.04);
    this.spandrels(0,.45,1.56,2.56,-8.54,3.38);
    const doorRim=arch(0,.45,1.78,2.74);ring(this.b(stone).set({}),doorRim.map(([x,y])=>[x,y,-8.38]),.15);
    for(let i=0;i<11;i++){const a=i/10*Math.PI;this.block(stone,[Math.cos(a)*1.02,2.29+Math.sin(a)*1.04,-8.39],[.17,.20,.37],[.85+i%3*.08,.88,.87]);}
    // A small attached shop bay and covered veranda, not another point of interest.
    this.block(plaster,[5.13,1.93,-12.75],[1.7,2.95,7.6]);
    this.block(stone,[5.13,.64,-12.75],[1.9,.66,7.75]);
    const wing=this.b(roof).set({tint:[.88,.94,.87]});wing.skin(10,16,(i,j)=>({p:[4.1+i/10*2.6,4.54-i/10*.99,-8.7-j/16*8.7],uv:[j/2,i/3]}),()=>[.3,1,0]);
    this.window(5.16,1.20,-8.91,1.2,1.68,true);
    for(const z of[-9.8,-12.6,-15.6])this.join(wood,[6.62,.44,z],[6.62,3.53,z],.15);
    for(let i=0;i<3;i++)this.block(stone,[0,.08+i*.073,-6.95-i*.48],[2.7-i*.15,.16,1.0]);
    // Crooked stone chimney with separate caps and a soot-dark throat.
    for(let i=0;i<7;i++)this.block(stone,[-2.3+i*.025,6.03+i*.57,-15.6],[.85,.59,.92],[.84+i%2*.12,.85,.82]);
    this.block(stone,[-2.12,10.01,-15.6],[1.13,.17,1.19]);this.block(iron,[-2.12,10.12,-15.6],[.62,.08,.63]);
    const fin=this.b(iron).set({});fin.lathe(0,9.76,-8.2,[[.15,0],[.15,.12],[.055,.24],[.14,.34],[.16,.47],[.03,.62],[0,.79]],16);
    // House sign: painted words on actual hanging wood, not an overlay title.
    this.sign('Лавка Мораны',3.09,3.32,-7.98,1.75,.5);
    for(const x of[2.5,3.7]){this.join(iron,[x,3.64,-8.36],[x,3.60,-7.98],.035);ring(this.b(iron),[[x,3.6,-7.98],[x,3.51,-7.98]],.018);}
    // Buttressed bay tower to the left gives the silhouette its storybook asymmetry.
    const tower=this.b(plaster).set({tint:[.93,.96,.96]});tower.lathe(-4.65,.45,-14.4,[[1.35,0],[1.46,.5],[1.43,3],[1.36,5.8],[1.49,5.9]],36,{u:3,v:2.2});
    this.b(roof).set({tint:[.84,.87,.82]}).lathe(-4.65,6.21,-14.4,[[1.88,0],[1.86,.14],[1.47,.43],[1.11,1],[.70,1.82],[.29,2.65],[.08,2.96],[0,3.04]],40,{u:5,v:.5});
    // Potted ferns, not more HUD/signage along the approach.
    for(const[x,z]of[[-1.9,-7.45],[2.07,-7.7],[5.88,-8.45]]){
      this.b(stone).set({tint:[.68,.71,.63]}).lathe(x,.1,z,[[.27,0],[.34,.09],[.43,.55],[.46,.57],[.47,.67],[.38,.69],[.33,.12]],16);
    }
    const ivy=this.mats.surface('Cottage foliage · real painted trailing ivy',this.mats.texture('forest_vine.webp'),[1.05,1.26,.82],{leaf:true,cut:.43});
    const fern=this.mats.surface('Cottage foliage · ferns growing from aged terracotta',this.mats.texture('forest_frond.webp'),[.98,1.19,.80],{leaf:true,cut:.43});
    for(const[x,z]of[[-1.9,-7.45],[2.07,-7.7],[5.88,-8.45]])cards(this.b(fern),x,.69,z,.94,.88,5,x,[.015,.02,.98,.98],{ao:.8,sway:.15,foot:.25});
    for(const[x,y,w,drop]of[[-3.8,4.12,.85,2.2],[-2.8,4.1,1.4,1.1],[3.45,4.14,1.15,2.8],[.15,6.85,.72,1.5]])hanging(this.b(ivy),[x-w/2,y,-8.18],[x+w/2,y,-8.18],drop,[.005,.005,.995,.995],{tint:[.86,1.16,.68],ao:.86,sway:.055});
    for(const x of[-2.5,2.52]){
      for(const side of[-1,1]){
        const X=x+side*.90;
        for(let j=0;j<4;j++)this.block(wood,[X-.15+j*.10,2.05,-8.24],[.09,1.42,.065],[.74,.85,.64]);
        for(const y of[1.48,2.62])this.join(iron,[X-.20,y,-8.18],[X+.20,y,-8.18],.032);
      }
      this.block(wood,[x,1.12,-8.17],[1.52,.28,.52],[.73,.77,.64]);
      for(let j=0;j<5;j++)cards(this.b(fern),x-.60+j*.30,1.28,-8.08,.42,.42+(j%2)*.13,2,j,[.01,.01,.99,.99],{ao:.8,sway:.08,foot:.5});
    }
    // Forged wall brackets carry actual small lanterns on either door jamb.
    for(const x of[-1.35,1.35]){
      this.join(iron,[x,2.50,-8.29],[x,2.52,-7.91],.034);this.join(iron,[x,2.53,-8.22],[x,2.29,-7.95],.027);
      this.b(iron).set({}).lathe(x,1.92,-7.91,[[0,0],[.14,0],[.18,.04],[.18,.09],[.14,.13]],12);
      this.b(iron).lathe(x,2.34,-7.91,[[.19,0],[.19,.03],[.10,.13],[.03,.17],[0,.18]],12);
      this.b(this.style.amber).set({}).lathe(x,2.05,-7.91,[[.115,0],[.115,.29]],12);
      for(let k=0;k<4;k++){const a=k/4*TAU;this.join(iron,[x+Math.cos(a)*.145,2.03,-7.91+Math.sin(a)*.145],[x+Math.cos(a)*.145,2.37,-7.91+Math.sin(a)*.145],.021);}
      this.lights.addWarm(x,2.20,-7.87,3.5,1.3);
    }
  }
  private spandrels(x:number,y:number,w:number,h:number,z:number,top:number):void {
    const r=w/2,cy=y+h-r,b=this.b(this.style.plaster).set({});
    for(let i=0;i<24;i++){const a=-r+i/24*w,c=-r+(i+1)/24*w;
      const Y=(t:number)=>cy+Math.sqrt(Math.max(0,r*r-t*t));
      frontPanel(b,[[x+a,Y(a)],[x+c,Y(c)],[x+c,top],[x+a,top]],z,.21);
    }
  }
  private sign(text:string,x:number,y:number,z:number,w:number,h:number):void {
    this.block(this.style.wood,[x,y,z-.03],[w+.1,h+.1,.10]);
    const tex=makeCanvasTexture(this.scene,`Hand-lettered world sign: ${text}`,{width:1024,height:256},c=>{c.fillStyle='#242724';c.fillRect(0,0,1024,256);c.fillStyle='#e0c385';c.textAlign='center';c.textBaseline='middle';c.font='500 112px "Cormorant Garamond",serif';c.fillText(text,512,138,965);c.strokeStyle='#b79d655e';c.lineWidth=3;c.strokeRect(14,14,996,228);});
    const mat=this.mats.surface(`Sign pigment · ${text}`,tex,[1.1,1.03,.87],{emission:.16}),b=this.b(mat).set({});
    b.quad([x+w/2,y-h/2,z+.035],[x-w/2,y-h/2,z+.035],[x-w/2,y+h/2,z+.035],[x+w/2,y+h/2,z+.035],[0,0,1],UV);
  }
  private door(name:string,x:number,z:number,w:number,h:number):TransformNode {
    const pivot=new TransformNode(name+' · forged hinge',this.scene);pivot.position.set(x,0,z);const b=new Batch(),y0=.45;
    for(let i=0;i<9;i++){
      const l=i/9*w+.008,r=(i+1)/9*w-.008,R=w/2,top=(X:number)=>y0+h-R+Math.sqrt(Math.max(0,R*R-(X-R)**2));
      b.set({tint:[.9+i%3*.04,.82+i%3*.04,.72+i%3*.04]});frontPanel(b,[[l,y0],[r,y0],[r,top(r)],[l,top(l)]],.015,.13);
    }
    const stock=b.toMesh(name,this.scene,this.style.wood);if(stock){stock.unfreezeWorldMatrix();stock.doNotSyncBoundingInfo=false;stock.parent=pivot;this.meshes.push(stock);}
    const metal=new Batch();
    for(const y of[.87,2.03])beam(metal,[.05,y,.09],[w-.10,y,.09],.10,.035);
    const handle=Array.from({length:25},(_,i)=>{const a=i/24*TAU;return[w-.24+Math.cos(a)*.067,1.50+Math.sin(a)*.098,.15];});ring(metal,handle,.014);
    const m=metal.toMesh(name+' · straps, rivets and pulled ring',this.scene,this.style.iron);if(m){m.unfreezeWorldMatrix();m.doNotSyncBoundingInfo=false;m.parent=pivot;this.meshes.push(m);}return pivot;
  }
  private interior():void {
    const {wood,stone,iron,white,amber}=this.style;
    // Individual oak floorboards, joints and a stone stair all occupy the same room.
    for(let j=0;j<20;j++)for(let k=0;k<5;k++){const z=-8.75-j*.47,x=-3.296+k*1.648;this.block(wood,[x,.38,z],[1.63,.14,.455],[.68+(j+k)%3*.08,.73,.70]);}
    for(const z of[-9.35,-11.5,-13.7,-15.9,-17.6]){this.join(wood,[-4.2,3.77,z],[4.2,3.77,z],.24,.30);for(const x of[-4.1,4.1])this.join(wood,[x,3.12,z],[x-Math.sign(x)*.7,3.74,z],.13);}
    this.block(wood,[0,3.94,-13.3],[8.5,.13,9.6]);
    // Long shop counter: panelled front, moulded top and shelves below.
    this.block(wood,[1.475,1.03,-14.70],[4.55,1.13,.88],[.80,.78,.72]);
    this.block(wood,[1.475,1.66,-14.70],[4.75,.17,1.10],[1.14,1.06,.90]);
    for(const y of[.52,1.44])this.join(wood,[-.85,y,-14.20],[3.82,y,-14.20],.08,.055);
    for(let i=0;i<7;i++)this.join(wood,[-.78+i*.75,.53,-14.16],[-.78+i*.75,1.43,-14.16],.075,.05);
    // Clear left-side service passage leads behind the counter to the cellar.
    this.shelf(-.9,-17.72,3.5,2.9);this.shelf(3.78,-11.4,1.25,2.8,Math.PI/2);
    this.shelf(-3.16,-10.12,1.5,2.5,0);
    // Upstairs exists physically; a latched oak gate closes the first flight.
    for(let i=0;i<14;i++){const y=.45+i*.205,z=-11.90-i*.37;this.block(wood,[-3.27,y,z],[1.63,.17,.39],[.83,.83,.79]);if(i%3===0)this.join(wood,[-4.02,y+.1,z],[-4.02,y+1.02,z],.07);}
    this.join(wood,[-4.02,1.4,-11.65],[-4.02,3.85,-16.6],.10);
    this.join(wood,[-2.52,1.4,-11.65],[-2.52,3.85,-16.6],.10);
    for(const x of[-4.01,-2.53])this.join(wood,[x,.45,-11.56],[x,1.67,-11.56],.11);
    for(const y of[.73,1.48])this.join(wood,[-3.99,y,-11.55],[-2.52,y,-11.55],.10);
    this.join(wood,[-3.96,.75,-11.54],[-2.57,1.48,-11.54],.09);this.block(iron,[-2.66,1.23,-11.48],[.12,.18,.05]);
    this.sign('Личные покои',-3.27,1.84,-11.53,1.22,.32);
    // Rear stone wall has a real service opening at x=2.95.
    this.block(stone,[.23,1.91,-18.13],[3.94,2.92,.32]);this.block(stone,[4.76,1.91,-18.13],[2.06,2.92,.32]);this.block(stone,[2.95,3.34,-18.13],[1.64,.31,.32]);
    this.spandrels(2.95,.45,1.52,2.48,-17.97,3.42);
    ring(this.b(stone),arch(2.95,.45,1.72,2.67).map(([x,y])=>[x,y,-17.88]),.12);
    // Actual descending treads, walls and handrail continue beyond the doorway.
    for(let i=0;i<13;i++){const z=-18.2-i*.37,y=.45-i*.192;this.block(stone,[2.95,y-.08,z],[1.49,.17,.4],[.65,.67,.70]);}
    for(const x of[2.04,3.86]){this.block(stone,[x,-.32,-20.6],[.27,4.9,5.35],[.75,.72,.67]);this.join(wood,[x,1.50,-18.2],[x,-.93,-22.95],.065);}
    this.block(stone,[2.95,2.63,-20.4],[2.0,.25,5.4]);this.block(iron,[2.95,-.55,-23.15],[1.65,3.4,.12]);
    // Lanterns, herb bundles, books, scales and ceramic stock — no shop HUD/NPC.
    for(const[x,y,z]of[[-2.4,2.1,-10.65],[3.3,2.18,-13.25],[1.3,2.28,-16.55],[2.95,.85,-20.25]]){
      const a=this.b(iron).set({});a.lathe(x,y,z,[[0,0],[.14,0],[.18,.04],[.17,.07],[.13,.09]],12);
      a.lathe(x,y+.39,z,[[.17,0],[.17,.03],[.15,.09],[.03,.16],[0,.17]],12);
      this.b(amber).set({}).lathe(x,y+.1,z,[[.09,0],[.09,.27]],12);
      this.join(iron,[x,y+.52,z],[x,y+.9,z],.02);this.lights.addWarm(x,y+.21,z,8,5);
      for(let i=0;i<4;i++){const A=i/4*TAU;this.join(iron,[x+Math.cos(A)*.145,y+.07,z+Math.sin(A)*.145],[x+Math.cos(A)*.145,y+.44,z+Math.sin(A)*.145],.022);}
    }
    for(const[i,x]of[-.48,-.19,.17,.51,2.16,2.50,3.01,3.38].entries())this.bottle(x,1.77,-14.65,i,.095+.025*(i%3));
    for(const[x,z]of[[-2.38,-16.5],[3.75,-16.8]]){this.b(stone).set({tint:[.85,.77,.59]}).lathe(x,.46,z,[[.22,0],[.31,.2],[.33,.48],[.22,.60],[.18,.63],[.20,.68],[.13,.68],[.14,.6]],16);}
    // Mortar and pestle on the counter, folded paper packets and a small ledger.
    this.b(stone).set({tint:[.56,.58,.53]}).lathe(2.8,1.77,-14.61,[[.12,0],[.20,.04],[.26,.26],[.26,.31],[.22,.31],[.11,.08],[0,.07]],22);
    beam(this.b(stone),[2.79,1.93,-14.61],[2.96,2.23,-14.63],.07);
    this.block(this.style.book[1],[1.68,1.82,-14.63],[.57,.09,.42]);this.block(white,[1.68,1.845,-14.63],[.53,.03,.40]);
    for(let i=0;i<5;i++)this.block(white,[3.2+(i%2)*.26,1.79+Math.floor(i/2)*.04,-14.6],[.24,.04,.30],[.75,.72,.61]);
  }
  private bottle(x:number,y:number,z:number,index:number,r:number):void {
    const m=this.style.jars[index%this.style.jars.length],b=this.b(m).set({tint:[1.2,1.1,1.0]});
    b.lathe(x,y,z,[[r*.7,0],[r,.03],[r,r*1.5],[r*.88,r*1.9],[r*.34,r*2.25],[r*.33,r*2.9],[r*.42,r*2.94],[r*.42,r*3.10]],16);
    this.b(this.style.wood).set({tint:[1.15,1.08,.9]}).lathe(x,y+r*3.1,z,[[r*.32,0],[r*.33,r*.35]],12);
    const paper=this.b(this.style.label).set({tint:[.93,.91,.82]});
    paper.skin(1,10,(i,j)=>{const u=j/10,a=(u-.5)*1.9;return{p:[x+Math.sin(a)*r*1.012,y+r*(.43+i*1.14),z+Math.cos(a)*r*1.012],uv:[(index%4+1-u)/4,i],ao:.92};},p=>[p[0]-x,0,p[2]-z]);

  }
  private shelf(x:number,z:number,w:number,h:number,yaw=0):void {
    const p=(a:number,b:number,c=0)=>[x+Math.cos(yaw)*a+Math.sin(yaw)*c,.46+b,z-Math.sin(yaw)*a+Math.cos(yaw)*c];
    for(const a of[-w/2,w/2])beam(this.b(this.style.wood),p(a,0),p(a,h),.12,.50);
    for(let j=0;j<5;j++){
      const y=j*h/4;beam(this.b(this.style.wood),p(-w/2,y),p(w/2,y),.53,.09);
      if(j===4)continue;
      for(let k=0;k<Math.floor(w/.18)-1;k++){
        const a=-w/2+.17+k*.18,height=.25+valueNoise(j*7+k,73)*.27;
        const color=this.style.book[(j+k)%5],bottom=y+.045;
        const book=this.b(color).set({tint:[.92+(k%3)*.035,.94,.90]});
        const axes=[[Math.cos(yaw),0,-Math.sin(yaw)],[0,1,0],[Math.sin(yaw),0,Math.cos(yaw)]];
        for(const side of[-1,1])book.box(p(a+side*.075,bottom+height/2,.01),[.008,height/2+.012,.174],axes,.3,{bottom:true});
        this.b(this.style.white).set({tint:[.66,.65,.55]}).box(p(a,bottom+height/2,-.005),[.065,height/2-.01,.15],axes,.33,{bottom:true});
        book.skin(12,6,(i,q)=>{const u=q/6,xx=a+(u-.5)*.154;return{p:p(xx,bottom+i/12*height,.169+Math.sin(u*Math.PI)*.015),uv:[1-u,i/12],ao:.86+.14*Math.sin(u*Math.PI)};},()=>[Math.sin(yaw),0,Math.cos(yaw)]);

      }
    }
  }
}
