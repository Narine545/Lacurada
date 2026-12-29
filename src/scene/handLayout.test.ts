import { describe, expect, it } from "vitest";
import { HAND_LIFT, handPaintOrder, handSlot, handScreenY, readingHandPose, restingHandSlot, springStep } from "./handLayout";

describe("a camera-local, spring-driven hand",()=>{
  it("fans down at the edges, overlaps right-over-left and compresses a large hand",()=>{
    const fan=Array.from({length:4},(_,i)=>restingHandSlot(i,4));
    expect(fan[0].x).toBeCloseTo(-fan[3].x);expect(fan[0].y).toBeLessThan(fan[1].y);expect(fan[0].angle).toBeGreaterThan(0);expect(fan[3].angle).toBeLessThan(0);
    expect(fan[3].z).toBeLessThan(fan[0].z);
    expect(restingHandSlot(1,12).x-restingHandSlot(0,12).x).toBeLessThan(fan[1].x-fan[0].x);
  });
  it("lifts only the visual, straightens it, and opens its neighbours without changing the resting collider",()=>{
    const base=restingHandSlot(1,4),snapshot=structuredClone(base),raised=handSlot(1,4,1,-1);
    expect(raised.lift).toBeGreaterThan(.5);expect(raised.forward).toBeLessThan(0);expect(raised.angle+raised.straighten).toBeCloseTo(0);
    expect(handSlot(0,4,1,-1).x).toBeLessThan(restingHandSlot(0,4).x);expect(handSlot(2,4,1,-1).x).toBeGreaterThan(restingHandSlot(2,4).x);
    expect(restingHandSlot(1,4)).toEqual(snapshot);
    expect(handSlot(2,4,-1,2).lift).toBeGreaterThan(0);expect(handSlot(2,4,-1,-1).lift).toBe(0);
  });
  it("bounds the entire fan, angle and depth even with a 201-card deck in a long match",()=>{
    for(const count of[1,5,17,64,128,201])for(const available of[1.7,3,6]){
      const slots=Array.from({length:count},(_,i)=>restingHandSlot(i,count,available));
      expect(slots.at(-1)!.x-slots[0].x).toBeLessThanOrEqual(available-1+1e-8);
      for(const slot of slots){expect(Math.abs(slot.angle)).toBeLessThan(.4);expect(slot.y).toBeGreaterThan(-.6);expect(slot.z).toBeGreaterThanOrEqual(-.22);}
    }
  });
  it("keeps the physical stack order fixed and extracts the complete print above its neighbours",()=>{
    for(const count of[4,8,17])for(let focus=0;focus<count;focus++){
      const raised=handSlot(focus,count,focus,-1),neighbours=Array.from({length:count},(_,i)=>restingHandSlot(i,count));
      const top=Math.max(...neighbours.map(n=>n.y+.75*Math.cos(n.angle)+.5*Math.abs(Math.sin(n.angle))));
      expect(raised.lift).toBeGreaterThanOrEqual(HAND_LIFT);expect(raised.y+raised.lift-.75).toBeGreaterThan(top);
      expect(handPaintOrder(focus)).toBe(focus*4);
    }
  });
  it("fits a complete reading print between the top margin and the fan at narrow and tall camera aspects",()=>{
    for(const [width,height,halfY] of [[1440,900,.83],[640,360,.83],[320,568,2.10],[390,844,2.56],[820,1180,1.71]]){
      const pixels=Math.min(360,Math.max(height<460?145:200,height*.42),width*.68),cardWidth=pixels/height*2*halfY/1.5;
      const rootY=-halfY*.91,available=Math.max(1.7,halfY*width/height*1.76/cardWidth);
      for(const count of[4,17]){
        const space={height,halfY,cardWidth,rootY,depth:1.35,localZ:0,tilt:-.08};
        const bottom=Math.min(...Array.from({length:count},(_,i)=>{const r=restingHandSlot(i,count,available);return handScreenY(r.y+.75*Math.cos(r.angle)+.5*Math.abs(Math.sin(r.angle)),{...space,localZ:r.z});}))-17;
        for(const index of[0,Math.floor(count/2),count-1]){
          const base=restingHandSlot(index,count,available),local={...space,localZ:base.z-.34},top=width<700&&height>width?124:height<470?68:112,pose=readingHandPose(local,top,bottom,width);
          expect(pose.scale).toBeGreaterThan(.5);expect(pose.scale).toBeLessThanOrEqual(1);
          const z=space.depth+(pose.y*Math.sin(space.tilt)+local.localZ*Math.cos(space.tilt))*cardWidth;
          expect(1.28*pose.scale*cardWidth*height*space.depth/(2*halfY*z),"both edges fit, including pointer-tilt clearance").toBeLessThanOrEqual(width-24+.1);
          expect(handScreenY(pose.y+.75*pose.scale,local)).toBeGreaterThanOrEqual(top-.1);
          const actualBottom=handScreenY(pose.y-.75*pose.scale,local);
          expect(actualBottom).toBeLessThanOrEqual(bottom+.1);
          expect(actualBottom-handScreenY(pose.y+.75*pose.scale,local),"readable pixels, not a misleading local scale at a different depth").toBeGreaterThan(height<470?160:280);
        }
      }
    }
  });
  it("has the same critically damped result at 30, 60 and 144Hz",()=>{
    const simulate=(hz:number)=>{let x=0,v=0;for(let i=0;i<hz;i++)[x,v]=springStep(x,v,1,1/hz);return[x,v];};
    const expected=simulate(30);for(const hz of[60,144]){const actual=simulate(hz);expect(actual[0]).toBeCloseTo(expected[0],10);expect(actual[1]).toBeCloseTo(expected[1],10);}
    expect(expected[0]).toBeGreaterThan(.9999);expect(expected[0]).toBeLessThanOrEqual(1);
  });
  it("does not jump or explode after a slow frame, and a zero dt leaves state alone",()=>{
    expect(springStep(.2,1,.9,0)).toEqual([.2,1]);
    const [x,v]=springStep(.2,1,.9,.5);expect(x).toBeGreaterThan(.89);expect(x).toBeLessThanOrEqual(.9);expect(Number.isFinite(v)).toBe(true);
    for(const count of[0,1,4,9,30])for(let i=0;i<count;i++)expect(Object.values(handSlot(i,count,-1,-1,2)).every(Number.isFinite)).toBe(true);
  });
});
