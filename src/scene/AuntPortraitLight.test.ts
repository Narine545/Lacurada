import {describe,expect,it} from "vitest";
import {PORTRAIT_FILL,portraitFillAt} from "./AuntPortraitLight";

describe("soft fill for the user's original aunt portraits",()=>{
  it("concentrates on the eyes and face, not the room or the foreground table",()=>{
    expect(portraitFillAt(.51,.176)).toBeGreaterThan(.6);
    expect(portraitFillAt(.51,.30)).toBeGreaterThan(portraitFillAt(.51,.55));
    expect(portraitFillAt(.51,.55)).toBeGreaterThan(portraitFillAt(.90,.30));
    for(const[u,v]of [[0,0],[1,0],[.5,0],[0,.5],[1,.5],[0,1],[1,1],[.5,1]])expect(portraitFillAt(u,v)).toBe(0);
  });
  it("preserves black/white and stays bounded without clipping or luminous eyes",()=>{
    const maximum=PORTRAIT_FILL.reduce((s,p)=>s+p.strength,0);expect(maximum*1.03).toBeLessThan(1);
    for(let u=0;u<=1;u+=.05)for(let v=0;v<=1;v+=.05){
      const light=portraitFillAt(u,v);expect(light).toBeGreaterThanOrEqual(0);expect(light).toBeLessThanOrEqual(maximum);
      for(const channel of[.96,.99,1.03])for(const value of[0,.02,.1,.5,.9,1]){
        const lit=value+value*(1-value)*light*channel;
        expect(lit).toBeGreaterThanOrEqual(value);expect(lit).toBeLessThanOrEqual(1);
        if(value===0||value===1)expect(lit).toBe(value);
      }
    }
  });
});
