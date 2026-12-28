import { describe, expect, it } from "vitest";
import { BOARD_CORNERS, BOARD_SIZE, handHeight, PILE_POSITIONS, PILE_SIZE, tableCameraFrame } from "./tableLayout";

function project(point:readonly number[],w:number,h:number,screenHeight:number,lean:number) {
  const f=tableCameraFrame(w,h,screenHeight,lean),[x,y,z]=point;
  const focal=h/(2*Math.tan(f.fov/2));
  const depth=f.distance-(y-.714)*Math.sin(f.elevation)-z*Math.cos(f.elevation);
  return {x:w/2-x*focal/depth,y:h/2-((y-.714)*Math.cos(f.elevation)-z*Math.sin(f.elevation))*focal/depth-f.offsetY*h/2};
}
const views=[[320,484,568],[390,760,844],[640,292,360],[980,409,490],[1024,519,600],[820,1085,1180],[1440,790,900],[1920,519,600],[2560,1330,1440]];

describe("a physical table and its seated / placement camera",()=>{
  it("prints all three rows in the same physical aspect ratio as the DOM board",()=>{
    const physicalWidth=BOARD_CORNERS[0][0]-BOARD_CORNERS[1][0],physicalDepth=BOARD_CORNERS[2][2]-BOARD_CORNERS[1][2];
    expect(physicalWidth/physicalDepth).toBeCloseTo(BOARD_SIZE.width/BOARD_SIZE.height,8);
    expect(PILE_SIZE.width/PILE_SIZE.depth).toBeCloseTo(2/3,8);
    expect(PILE_POSITIONS.main[0]).toBeGreaterThan(BOARD_CORNERS[0][0]);
    expect(PILE_POSITIONS.side[0]).toBeGreaterThan(BOARD_CORNERS[0][0]);
  });
  it("keeps all three rows, the eyes and the actual stacks inside the supported viewports",()=>{
    for(const[w,h,sh]of views)for(const lean of[0,.25,.5,.75,1]){
      const board=BOARD_CORNERS.map(p=>project(p,w,h,sh,lean));
      for(const p of board){expect(Number.isFinite(p.x+p.y)).toBe(true);expect(p.x).toBeGreaterThanOrEqual(0);expect(p.x).toBeLessThanOrEqual(w);expect(p.y).toBeGreaterThanOrEqual(0);expect(p.y).toBeLessThanOrEqual(h);}
      for(const pile of Object.values(PILE_POSITIONS))for(const dx of[-PILE_SIZE.width/2,PILE_SIZE.width/2]){
        const p=project([pile[0]+dx,pile[1]+.2,pile[2]],w,h,sh,lean);expect(p.x).toBeGreaterThan(0);expect(p.x).toBeLessThan(w);
      }
      if(lean===0){const eyes=project([0,1.48,-4.35],w,h,sh,lean);expect(eyes.y).toBeGreaterThanOrEqual(0);expect(eyes.y).toBeLessThan(h);}
    }
  });
  it("leans above the same table rather than teleporting to an unrelated board",()=>{
    for(const[w,h,sh]of views){
      const seated=tableCameraFrame(w,h,sh,0),overhead=tableCameraFrame(w,h,sh,1);
      expect(overhead.elevation).toBeGreaterThan(seated.elevation);expect(overhead.elevation).toBeCloseTo(1.35,8);
      expect(seated.distance).toBeGreaterThan(5);expect(overhead.distance).toBeGreaterThan(5);
      const center=project([0,.714,0],w,h,sh,0);
      expect(center.x).toBeCloseTo(w/2,5);
    }
    expect(handHeight(360)).toBe(114);expect(handHeight(900)).toBe(216);expect(handHeight(1440)).toBe(244);
  });
});
