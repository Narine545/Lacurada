import {describe,expect,it} from "vitest";
import {AUNT_FRAME,CROSSED_FRAME,portraitUVs,AuntExpressionFade} from "./AuntPortraitComposition";

const ready=()=>true;
const settle=(fade:AuntExpressionFade)=>{for(let i=0;i<20;i++)fade.update(1/60,false,ready);};

describe("one registered frame for twelve authored aunt poses",()=>{
  it("leaves all eleven 2752×1536 compositions completely uncropped",()=>{
    expect(portraitUVs(AUNT_FRAME)).toEqual({uScale:1,vScale:1,uOffset:0,vOffset:0});
  });
  it("fits the 2096×1184 crossed-arms source isotropically and anchors its room",()=>{
    const uv=portraitUVs(CROSSED_FRAME),frameAspect=AUNT_FRAME.width/AUNT_FRAME.height;
    expect(uv.uScale).toBe(1);expect(uv.uOffset).toBe(0);
    expect(CROSSED_FRAME.width*uv.uScale/(CROSSED_FRAME.height*uv.vScale)).toBeCloseTo(frameAspect,12);
    expect((1-uv.vOffset-uv.vScale)*CROSSED_FRAME.height).toBeCloseTo(5,10);
    expect(uv.vScale).toBeGreaterThan(.98);expect(uv.vOffset).toBeGreaterThanOrEqual(0);
    expect(uv.vOffset+uv.vScale).toBeLessThanOrEqual(1);
  });
  it("keeps UVs inside the source even for future portrait-shaped compositions",()=>{
    for(const source of [{width:100,height:200},{width:4000,height:500},{...CROSSED_FRAME,topInset:-50},{...CROSSED_FRAME,topInset:500}]){
      const uv=portraitUVs(source);
      expect(uv.uOffset).toBeGreaterThanOrEqual(0);expect(uv.vOffset).toBeGreaterThanOrEqual(0);
      expect(uv.uOffset+uv.uScale).toBeLessThanOrEqual(1);expect(uv.vOffset+uv.vScale).toBeLessThanOrEqual(1);
      expect(source.width*uv.uScale/(source.height*uv.vScale)).toBeCloseTo(AUNT_FRAME.width/AUNT_FRAME.height,10);
    }
    expect(()=>portraitUVs({width:0,height:1536})).toThrow(RangeError);
  });
});

describe("quiet, interruption-safe expression changes",()=>{
  it("waits for the actual source texture and finishes at exactly the opaque target",()=>{
    const fade=new AuntExpressionFade();fade.request("crossed");fade.update(.016,false,()=>false);
    expect(fade.current).toBe("calm");expect(fade.active).toBe(false);
    fade.update(.016,false,ready);expect(fade.current).toBe("calm");expect(fade.target).toBe("crossed");
    expect(fade.alpha).toBeGreaterThan(0);expect(fade.alpha).toBeLessThan(.02);
    settle(fade);expect(fade.current).toBe("crossed");expect(fade.alpha).toBe(1);expect(fade.active).toBe(false);
  });
  it("does not replace a half-visible face when several new poses are requested",()=>{
    const fade=new AuntExpressionFade();fade.request("crossed");
    for(let i=0;i<8;i++)fade.update(1/60,false,ready);
    const before=fade.alpha;fade.request("explain");fade.request("talk");fade.update(1/60,false,ready);
    expect(fade.current).toBe("calm");expect(fade.target).toBe("crossed");expect(fade.alpha).toBeGreaterThan(before);
    while(fade.active)fade.update(1/60,false,ready);
    expect(fade.current).toBe("crossed");fade.update(1/60,false,ready);
    expect(fade.current).toBe("crossed");expect(fade.target).toBe("talk");
    settle(fade);expect(fade.current).toBe("talk");expect(fade.active).toBe(false);
  });
  it("uses the same aligned final pose immediately with reduced motion",()=>{
    const fade=new AuntExpressionFade();fade.request("talk");fade.update(.03,false,ready);
    fade.request("crossed");fade.update(0,true,ready);
    expect(fade.current).toBe("crossed");expect(fade.target).toBe("crossed");expect(fade.active).toBe(false);
  });
  it("does not jump a whole dissolve on a resumed tab or invalid frame delta",()=>{
    const fade=new AuntExpressionFade();fade.request("crossed");fade.update(10,false,ready);
    expect(fade.alpha).toBeLessThan(.15);const before=fade.alpha;
    fade.update(NaN,false,ready);fade.update(-1,false,ready);expect(fade.alpha).toBe(before);
  });
});
