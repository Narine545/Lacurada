import {describe,expect,it} from "vitest";
import {normalizeSoundMix} from "./soundMix";
describe("independent, restrained sound levels",()=>{
  it("starts quietly and accepts a completely silent music/effects bus",()=>{
    expect(normalizeSoundMix(null)).toEqual({music:.35,effects:.5});expect(normalizeSoundMix({music:0,effects:0})).toEqual({music:0,effects:0});
  });
  it("bounds corrupt values without treating an invalid stored level as max volume",()=>{
    expect(normalizeSoundMix({music:Infinity,effects:-3})).toEqual({music:.35,effects:0});expect(normalizeSoundMix({music:2,effects:NaN})).toEqual({music:1,effects:.5});
  });
});
