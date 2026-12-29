import { describe, expect, it } from "vitest";
import { BOARD_CORNERS, BOARD_SIZE, TABLE, PILE_POSITIONS, PILE_SIZE, CANDLE_POSITIONS, BELL_AREA, tableCameraPose, mixCameraPose, boardPoint, type CameraPose } from "./tableLayout";

function project([x,y,z]:readonly number[],w:number,h:number,f:CameraPose) {
  const p=f.position,t=f.target,forward=t.map((v,i)=>v-p[i]);
  const length=Math.hypot(...forward);for(let i=0;i<3;i++)forward[i]/=length;
  const right=[forward[2],0,-forward[0]],rl=Math.hypot(...right);for(let i=0;i<3;i++)right[i]/=rl;
  const up=[forward[1]*right[2],forward[2]*right[0]-forward[0]*right[2],-forward[1]*right[0]];
  const delta=[x-p[0],y-p[1],z-p[2]],dot=(a:number[],b:number[])=>a.reduce((n,v,i)=>n+v*b[i],0),depth=dot(delta,forward),focal=h/(2*Math.tan(f.fov/2));
  return{x:w/2+dot(delta,right)*focal/depth,y:h/2-dot(delta,up)*focal/depth};
}
const views=[[320,568],[390,844],[640,360],[980,490],[1024,600],[820,1180],[1440,900],[1920,600],[2560,1440]];

describe("a fixed world-space table seen from a seated eye",()=>{
  it("places proportional adjacent decks low on the right, with life candles and the ceiling bell on the left",()=>{
    expect((BOARD_CORNERS[0][0]-BOARD_CORNERS[1][0])/(BOARD_CORNERS[2][2]-BOARD_CORNERS[1][2])).toBeCloseTo(BOARD_SIZE.width/BOARD_SIZE.height,8);
    expect(PILE_SIZE.width/PILE_SIZE.depth).toBeCloseTo(2/3,8);expect(TABLE.y).toBe(0);
    expect(PILE_POSITIONS.main[0]).toBeLessThan(-2.7);expect(PILE_POSITIONS.side[0]).toBeLessThan(PILE_POSITIONS.main[0]);
    expect(Math.abs(PILE_POSITIONS.main[2]-PILE_POSITIONS.side[2])).toBeLessThan(.5);
    const pose=tableCameraPose(1440,900,"seated");
    for(const pile of Object.values(PILE_POSITIONS)){const p=project(pile,1440,900,pose);expect(p.x).toBeGreaterThan(1000);expect(p.y).toBeGreaterThan(600);}
    for(const pos of Object.values(CANDLE_POSITIONS))expect(project(pos,1440,900,pose).x).toBeLessThan(450);
    expect(project([BELL_AREA.x,1.85,BELL_AREA.z],1440,900,pose).x).toBeGreaterThan(40);
  });
  it("keeps the actual near table edge below the viewport, including narrow portrait windows",()=>{
    for(const[w,h]of views){
      const pose=tableCameraPose(w,h,"seated");
      const front=project([0,TABLE.y,TABLE.centerZ+TABLE.depth/2],w,h,pose);expect(front.y,`${w}×${h}`).toBeGreaterThan(h);
      const board=BOARD_CORNERS.map(p=>project(p,w,h,pose));expect(board.every(p=>Number.isFinite(p.x+p.y))).toBe(true);
      expect(Math.min(...board.map(p=>p.x)),`${w}×${h} left`).toBeGreaterThanOrEqual(0);
      expect(Math.max(...board.map(p=>p.x)),`${w}×${h} right`).toBeLessThanOrEqual(w);
      expect(Math.max(...board.map(p=>p.x))-Math.min(...board.map(p=>p.x))).toBeGreaterThan(w/h<1?180:h*.65);
    }
  });
  it("looks up from the same leaned eye to reveal the queue, not a fit-all dashboard",()=>{
    const field=tableCameraPose(1440,900,"field"),queue=tableCameraPose(1440,900,"queue");expect(queue.position).toEqual(field.position);
    expect(project(BOARD_CORNERS[0],1440,900,field).y).toBeLessThan(0);expect(project(BOARD_CORNERS[0],1440,900,queue).y).toBeGreaterThan(150);
    expect(project(boardPoint(0,592),1440,900,queue).y).toBeGreaterThan(900);
    const seated=tableCameraPose(1440,900,"seated"),deck=tableCameraPose(1440,900,"decks");expect(deck.position).toEqual(seated.position);
    for(const p of Object.values(PILE_POSITIONS)){const screen=project(p,1440,900,deck);expect(screen.x).toBeGreaterThan(200);expect(screen.x).toBeLessThan(1250);expect(screen.y).toBeGreaterThan(200);expect(screen.y).toBeLessThan(800);}
  });
  it("interpolates camera poses without mutating any physical layout or shared pose",()=>{
    const before=JSON.stringify([BOARD_CORNERS,PILE_POSITIONS,TABLE,CANDLE_POSITIONS,BELL_AREA]);
    for(const[w,h]of views)for(const view of["field","queue","decks","balance"] as const){
      const a=tableCameraPose(w,h,"seated"),b=tableCameraPose(w,h,view),a0=structuredClone(a),b0=structuredClone(b);
      expect(mixCameraPose(a,b,0)).toEqual(a);expect(mixCameraPose(a,b,1)).toEqual(b);
      for(const t of[.25,.5,.75])expect(Object.values(mixCameraPose(a,b,t)).flat().every(Number.isFinite)).toBe(true);
      expect(a).toEqual(a0);expect(b).toEqual(b0);
    }
    expect(JSON.stringify([BOARD_CORNERS,PILE_POSITIONS,TABLE,CANDLE_POSITIONS,BELL_AREA])).toBe(before);
  });
});
