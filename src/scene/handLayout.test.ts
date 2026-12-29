import { describe, expect, it } from "vitest";
import { handSlot, restingHandSlot, springStep } from "./handLayout";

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
