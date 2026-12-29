import { describe, expect, it } from "vitest";
import { advanceBell, pullBell, restingBell } from "./bellPhysics";

describe("a pulled ceiling bell",()=>{
  it("receives a real impulse, lags its clapper and settles rather than looping a sine",()=>{
    const bell=restingBell();pullBell(bell);expect(bell.velocity).toBeGreaterThan(0);expect(bell.stretchVelocity).toBeGreaterThan(0);
    for(let i=0;i<30;i++)advanceBell(bell,1/120);
    expect(bell.angle).toBeGreaterThan(.1);expect(bell.clapper).not.toBeCloseTo(bell.angle,2);
    for(let i=0;i<2400;i++)advanceBell(bell,1/120);
    expect(Math.abs(bell.angle)).toBeLessThan(.001);expect(Math.abs(bell.velocity)).toBeLessThan(.001);expect(Math.abs(bell.stretch)).toBeLessThan(.0001);
  });
  it("uses the same fixed-step motion at 30, 60 and 144Hz",()=>{
    const run=(hz:number)=>{const s=restingBell();pullBell(s);for(let i=0;i<hz*4;i++)advanceBell(s,1/hz);return[s.angle,s.velocity,s.clapper,s.stretch];};
    const expected=run(30);for(const hz of[60,144])run(hz).forEach((v,i)=>expect(v).toBeCloseTo(expected[i],9));
  });
  it("stays bounded after repeated pulls and a stalled frame",()=>{
    const s=restingBell();for(let i=0;i<10;i++)pullBell(s);advanceBell(s,2);
    expect(Object.values(s).every(Number.isFinite)).toBe(true);expect(Math.abs(s.angle)).toBeLessThan(.5);expect(Math.abs(s.clapper)).toBeLessThanOrEqual(.42);
  });
});
