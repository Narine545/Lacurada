import {describe,expect,it} from "vitest";
import {conversationTop,storyConversationLayout} from "./storyConversationLayout";

describe("a generous seated narrative composition",()=>{
  it("borrows the foreground instead of the old narrow obstacle-free corner",()=>{
    for(const[width,height]of[[1440,900],[1184,865],[1024,768],[390,844],[320,568],[844,390]]){
      const region=storyConversationLayout(width,height,{width:.84});
      expect(region.width).toBeGreaterThanOrEqual(Math.min(1080,width*.8));
      expect(region.height).toBeGreaterThan(250);
      expect(region.x).toBeGreaterThanOrEqual(0);expect(region.x+region.width).toBeLessThanOrEqual(width);
      expect(region.y).toBeGreaterThanOrEqual(82);expect(region.y+region.height).toBeLessThan(height);
    }
  });
  it("makes room for the desktop debugger without abandoning a broad live line",()=>{
    const region=storyConversationLayout(1440,900,{width:.84},true);
    expect(region.x).toBeGreaterThanOrEqual(338);expect(region.width).toBeGreaterThan(900);
    expect(region.x+region.width).toBeLessThan(1440);
  });
  it("expands upwards below her eyes for long text, with no clipped/scroll container",()=>{
    const region=storyConversationLayout(1184,865,{width:.84});
    const short=conversationTop(region,865,110),long=conversationTop(region,865,480);
    expect(short).toBeGreaterThan(300);expect(long).toBeLessThan(short);expect(long).toBeGreaterThanOrEqual(region.y);
    expect(long+480).toBeLessThanOrEqual(region.y+region.height);
  });
});
