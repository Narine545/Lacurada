import { describe, expect, it } from "vitest";
import { handHitRegion } from "./handHitRegion";
import type { Quad } from "./projective";
const rect=(x:number,y:number,w:number,h:number):Quad=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
describe("a single full-face native hand target",()=>{
  it("includes the whole rising face, not an overflowing child or a narrow strip",()=>{
    const region=handHitRegion(rect(200,700,200,300),rect(190,450,230,345));
    expect(region.bounds).toEqual(rect(190,450,230,550));expect(region.clip).toContain('0.0000% 0.0000%');expect(region.clip).toContain('100.0000% 62.7273%');
  });
  it("does not mutate either projected quad or let tilted corners fall outside the target",()=>{
    const rest=rect(20,30,160,240),face:Quad=[{x:30,y:-30},{x:195,y:0},{x:175,y:235},{x:5,y:210}],before=structuredClone([rest,face]);
    const region=handHitRegion(rest,face);expect([rest,face]).toEqual(before);expect(region.bounds).toEqual(rect(5,-30,190,300));
    const points=[...rest,...face];for(const p of points){expect(p.x).toBeGreaterThanOrEqual(region.bounds[0].x);expect(p.y).toBeGreaterThanOrEqual(region.bounds[0].y);expect(p.x).toBeLessThanOrEqual(region.bounds[2].x);expect(p.y).toBeLessThanOrEqual(region.bounds[2].y);}
  });
  it("handles a stationary face without duplicated vertices or nonfinite CSS",()=>{
    const q=rect(0,0,160,240),region=handHitRegion(q,q);expect(region.bounds).toEqual(q);expect(region.clip).not.toMatch(/NaN|Infinity/);expect(region.clip.split(',')).toHaveLength(4);
  });
});
