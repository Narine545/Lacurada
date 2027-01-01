import {describe,expect,it} from "vitest";
import {AUNT_PORTRAITS} from "./AuntPortrait";
import {AuntPortraitColour,portraitColourArea,portraitColourAt,PORTRAIT_COLOUR_GLSL} from "./AuntPortraitColour";
import type {AuntExpression} from "./AuntPortraitComposition";

const poses=Object.keys(AUNT_PORTRAITS) as AuntExpression[];
describe("original pigment on the aunt, not extra face illumination",()=>{
  it("registers every one of the twelve labelled original expressions",()=>{
    expect(poses).toHaveLength(12);
    const names={facepalm:"Делает фейспалм.webp",leaning:"Чуть подаётся вперёд в кресле говоря что-то.webp",crossedTalk:"Руки скрещены говорит 1_new.webp",crossedReply:"Руки скрещены говорит 2_new.webp",dreamy:"Руки скрещены о чём то мечтательно говорит прикрыв глаза_new.webp",amused:"Прикрывает улыбку закрыв глааза_new.webp",relaxed:"Откинулась в расслабленной позе руки за голловой смотрит как на жертву_new.webp"};
    for(const[key,file]of Object.entries(names))expect(decodeURI(AUNT_PORTRAITS[key as AuntExpression])).toContain(file);
  });
  it("fully protects the face core without changing any outer room/table boundary",()=>{
    for(const pose of poses){
      const[x,y]=portraitColourArea(pose).auntHead;expect(portraitColourAt(x,y,pose)).toBe(1);
      for(const[u,v]of[[0,0],[1,1],[.5,0],[.5,1],[.08,.2],[.10,.6],[.9,.35],[.98,.7],[.5,.96]])expect(portraitColourAt(u,v,pose)).toBe(0);
    }
  });
  it("follows the relaxed raised arms without opening that window in crossed-arm poses",()=>{
    expect(portraitColourAt(.28,.22,"relaxed")).toBe(1);
    for(const pose of["crossed","crossedTalk","crossedReply","dreamy"] as const)expect(portraitColourAt(.28,.22,pose)).toBe(0);
  });
  it("keeps feathered overlaps bounded instead of adding pools of white light",()=>{
    for(const pose of poses)for(let v=0;v<=1;v+=.025)for(let u=0;u<=1;u+=.025){
      const mask=portraitColourAt(u,v,pose);expect(mask).toBeGreaterThanOrEqual(0);expect(mask).toBeLessThanOrEqual(1);
      for(const source of[0,.1,.5,1])for(const graded of[0,.3,.7,1]){
        const mixed=graded+(source-graded)*mask;
        expect(mixed).toBeGreaterThanOrEqual(Math.min(source,graded)-1e-12);expect(mixed).toBeLessThanOrEqual(Math.max(source,graded)+1e-12);
      }
    }
  });
  it("has no hard ellipse edge on the face/window boundary",()=>{
    for(const pose of poses)for(let u=.2;u<=.8;u+=.01)for(let v=.01;v<.9;v+=.01){
      expect(Math.abs(portraitColourAt(u,v,pose)-portraitColourAt(u+.001,v,pose))).toBeLessThan(.1);
      expect(Math.abs(portraitColourAt(u,v,pose)-portraitColourAt(u,v+.001,pose))).toBeLessThan(.1);
    }
  });
  it("restores the actual sampled RGB after exposure and never modifies alpha or adds fill",()=>{
    const code=AuntPortraitColour.prototype.getCustomCode.call({} as AuntPortraitColour,"fragment")!;
    expect(code.CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR).toContain("TEXRD(emissiveSampler,vEmissiveUV).rgb");
    expect(code.CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR).toContain("mix(color.rgb,auntSource");
    expect(code.CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR).not.toContain("color.a");
    expect(code.CUSTOM_FRAGMENT_BEFORE_FOG).toBeUndefined();
    expect(PORTRAIT_COLOUR_GLSL).not.toContain("texture");expect(PORTRAIT_COLOUR_GLSL).not.toContain("luma");
  });
});
