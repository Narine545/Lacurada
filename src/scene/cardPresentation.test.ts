import {describe,expect,it} from "vitest";
import {airbornePose,smoothStep,strikePose} from "./cardPresentation";

describe("world-space card presentation, independent of combat RNG",()=>{
  it("keeps flying stock above its slot; continuous motion is small, never a slot-sized wobble",()=>{
    for(const uid of[1,37,10000])for(let time=0;time<20;time+=.13){
      const pose=airbornePose(time,uid,false),next=airbornePose(time+.016,uid,false);
      expect(pose.lift).toBeGreaterThan(.14);expect(pose.lift).toBeLessThan(.19);
      expect(Math.abs(pose.roll)).toBeLessThan(.02);expect(Math.abs(next.lift-pose.lift)).toBeLessThan(.001);
    }
    expect(airbornePose(0,1,false)).not.toEqual(airbornePose(0,2,false));
  });
  it("uses one static elevated pose for reduced motion, including the same readable flying state",()=>{
    expect(airbornePose(0,1,true)).toEqual({lift:.165,pitch:0,roll:0});
    expect(airbornePose(999,317,true)).toEqual(airbornePose(0,1,true));
  });
  it("winds up, makes contact, and returns exactly to its original pose without an elastic overshoot",()=>{
    expect(strikePose(0).travel).toBeCloseTo(0);expect(strikePose(.2).travel).toBeLessThan(0);
    expect(strikePose(.46).travel).toBeCloseTo(.665);expect(strikePose(.46).impact).toBe(1);
    expect(strikePose(1).travel).toBe(0);expect(strikePose(1).lift).toBeCloseTo(0);
    expect(strikePose(.46,true).lift).toBeGreaterThan(strikePose(.46,false).lift*3);
    expect(strikePose(.46,false,true).travel).toBeLessThan(strikePose(.46).travel);
    expect(strikePose(-1)).toEqual(strikePose(0));expect(strikePose(2)).toEqual(strikePose(1));
  });
  it("clamps arrival at both ends rather than taking a wall-clock-dependent step",()=>{
    expect(smoothStep(-.1)).toBe(0);expect(smoothStep(0)).toBe(0);expect(smoothStep(.5)).toBe(.5);expect(smoothStep(1)).toBe(1);expect(smoothStep(7)).toBe(1);
  });
});
