import {describe,expect,it} from "vitest";
import {DEFAULT_TEXT_STYLE,migrateTextStyle,normalizeTextStyle,paletteTextStyle,TEXT_PALETTES,textContrast} from "./textStyle";
import {DIALOGUE_FONTS,dialogueFont} from "./dialogueFonts";

describe("distinct voices and selectable local Cyrillic fonts",()=>{
  it("restores Retro Clash and retains all five requested exact ink/edge pairs",()=>{
    expect(TEXT_PALETTES[0]).toMatchObject({id:"retro-clash",ink:"#FBF0D6",reply:"#F69550"});
    expect(TEXT_PALETTES.slice(1).map(p=>[p.ink,p.edge])).toEqual([
      ["#F7B538","#780116"],["#EDF1F5","#0145F2"],["#FEC700","#02462E"],["#C3D809","#222022"],["#EFEDE6","#CD0000"],
    ]);
    for(const p of TEXT_PALETTES){
      const style=paletteTextStyle(p.id,{...DEFAULT_TEXT_STYLE,size:40,leading:1.4});
      expect(style).toMatchObject({palette:p.id,ink:p.ink,reply:p.reply,edge:p.edge,size:40,leading:1.4});
      expect(style.reply).not.toBe(style.ink);expect(normalizeTextStyle(style)).toEqual(style);
    }
  });
  it("does not bring the rejected monochrome default back from v1 storage",()=>{
    expect(migrateTextStyle({palette:"amber-wine",ink:"#F7B538",reply:"#F7B538",edge:"#780116"})).toEqual(DEFAULT_TEXT_STYLE);
    expect(migrateTextStyle({palette:"mist-cobalt",ink:"#EDF1F5",reply:"#EDF1F5",edge:"#0145F2",size:38})).toMatchObject({palette:"mist-cobalt",ink:"#EDF1F5",reply:"#99B6FF",size:38});
    expect(migrateTextStyle({palette:"custom",ink:"#ABCDEF",reply:"#FEDCBA",size:37})).toMatchObject({ink:"#ABCDEF",reply:"#FEDCBA",size:37});
  });
  it("safely normalizes invalid colours, numbers and unknown fonts",()=>{
    for(const value of[undefined,null,"broken",[],{palette:"missing"}])expect(normalizeTextStyle(value)).toEqual(DEFAULT_TEXT_STYLE);
    expect(normalizeTextStyle({ink:"url(bad)",size:NaN,leading:Infinity,font:"missing"})).toEqual(DEFAULT_TEXT_STYLE);
    expect(normalizeTextStyle({...DEFAULT_TEXT_STYLE,blur:40,backdrop:-1,accents:false})).toMatchObject({blur:16,backdrop:0,accents:false});
  });
  it("retains independent voice fonts, including Rubik Doodle Shadow, without forcing display type everywhere",()=>{
    expect(DIALOGUE_FONTS).toHaveLength(9);expect(new Set(DIALOGUE_FONTS.map(f=>f.id)).size).toBe(9);
    expect(dialogueFont("rubik-doodle-shadow").name).toBe("Rubik Doodle Shadow");
    const style=normalizeTextStyle({...DEFAULT_TEXT_STYLE,font:"rubik-doodle-shadow",replyFont:"comfortaa"});
    expect(style.font).toBe("rubik-doodle-shadow");expect(style.replyFont).toBe("comfortaa");
    expect(DEFAULT_TEXT_STYLE.font).not.toBe(DEFAULT_TEXT_STYLE.replyFont);
  });
  it("bounds numeric controls and preserves custom roles and explicit no-motion",()=>{
    expect(normalizeTextStyle({palette:"custom",ink:"#abcdef",reply:"#fedcba",edge:"#123456",size:500,leading:-3,width:2,outline:-1,shadow:9,motion:"off"})).toEqual({
      ...DEFAULT_TEXT_STYLE,palette:"custom",ink:"#ABCDEF",reply:"#FEDCBA",edge:"#123456",size:48,leading:1.05,width:.96,outline:0,shadow:1,motion:"off",
    });
  });
  it("measures pair luminance, not a whole-scene contrast claim",()=>{
    expect(textContrast("#FFFFFF","#000000")).toBeCloseTo(21,6);expect(textContrast("#F7B538","#F7B538")).toBe(1);
    for(const p of TEXT_PALETTES){expect(textContrast(p.ink,p.edge)).toBeGreaterThan(4.5);expect(textContrast(p.ink,p.edge)).toBeCloseTo(textContrast(p.edge,p.ink),9);}
  });
});
