import {describe,expect,it} from "vitest";
import {overlapArea,placeAuntAside,type AsideRect} from "./auntAsideLayout";
describe("the aunt speaks in empty space, not over the turn/round controls",()=>{
  it("puts the reported desktop line on the other side of the room",()=>{
    const hud:AsideRect[]=[{x:15,y:12,width:1170,height:45},{x:15,y:75,width:390,height:25},{x:15,y:121,width:240,height:68},{x:1050,y:76,width:120,height:38}];
    const r=placeAuntAside(1200,867,{width:300,height:110},hud,[{x:420,y:22,width:400,height:265}])!;
    expect(r).not.toBeNull();expect(r.x).toBeGreaterThan(820);for(const block of hud)expect(overlapArea(r,block,12)).toBe(0);
  });
  it("finds room below mobile controls and does not oscillate between equally clear anchors",()=>{
    const hard=[{x:12,y:5,width:366,height:145},{x:0,y:620,width:390,height:224}];
    const r=placeAuntAside(390,844,{width:330,height:135},hard)!;expect(r.y).toBeGreaterThan(160);expect(r.y+135).toBeLessThan(620);
    expect(placeAuntAside(390,844,{width:330,height:135},hard,[],r)).toEqual(r);
  });
  it("does not cover controls just to force a line onto a full screen",()=>{
    expect(placeAuntAside(320,360,{width:280,height:140},[{x:0,y:0,width:320,height:360}])).toBeNull();
  });
});
