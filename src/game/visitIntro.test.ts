import {describe,expect,it,vi,afterEach} from "vitest";
import {firstVisitCue,VisitIntro,type IntroContext} from "./visitIntro";
const start:IntroContext={turn:1,drawPending:false,board:[],selected:null,blood:0};
afterEach(()=>vi.unstubAllGlobals());
describe("the aunt teaches once, through real actions",()=>{
  it("follows the ember, sacrifice, placement and first draw without forcing moves",()=>{
    expect(firstVisitCue(start)).toBe("ember");expect(firstVisitCue({...start,selected:{costType:"free",cost:0}})).toBe("place");
    expect(firstVisitCue({...start,board:["ember"]})).toBe("blood");
    expect(firstVisitCue({...start,board:["ember"],selected:{costType:"blood",cost:1}})).toBe("sacrifice");
    expect(firstVisitCue({...start,board:["ember"],selected:{costType:"blood",cost:1},blood:1})).toBe("commit");
    expect(firstVisitCue({...start,board:["hero_huntress"]})).toBe("bell");expect(firstVisitCue({...start,turn:2,drawPending:true})).toBe("draw");
  });
  it("does not repeat instructions across reloads or keep teaching after the first draw",()=>{
    const store=new Map<string,string>();vi.stubGlobal("localStorage",{getItem:(k:string)=>store.get(k),setItem:(k:string,v:string)=>store.set(k,v)});
    expect(new VisitIntro().next(start)).toContain("уголька");expect(new VisitIntro().next(start)).toBeNull();
    expect(new VisitIntro().next({...start,turn:2,drawPending:true})).toContain("одну карту");expect(new VisitIntro().next({...start,board:["ember"]})).toBeNull();
  });
  it("restarts instructions only after an explicit New Game and persists that reset",()=>{
    const store=new Map<string,string>();vi.stubGlobal("localStorage",{getItem:(k:string)=>store.get(k),setItem:(k:string,v:string)=>store.set(k,v)});
    const intro=new VisitIntro();intro.next({...start,turn:2,drawPending:true});expect(new VisitIntro().finished).toBe(true);
    intro.reset();const replay=new VisitIntro();expect(replay.finished).toBe(false);expect(replay.next(start)).toContain("уголька");
  });
  it("survives unavailable or malformed storage",()=>{
    vi.stubGlobal("localStorage",{getItem:()=>{throw new Error("blocked");},setItem:()=>{throw new Error("blocked");}});
    const intro=new VisitIntro();expect(intro.next(start)).not.toBeNull();expect(intro.next(start)).toBeNull();
  });
});
