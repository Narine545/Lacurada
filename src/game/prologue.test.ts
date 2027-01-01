import {afterEach,describe,it,expect,vi} from "vitest";
import {PROLOGUE,PROLOGUE_KEY,hasSeenPrologue,rememberPrologue} from "./prologue";
afterEach(()=>vi.unstubAllGlobals());
describe("the first-person prologue",()=>{
  it("retains Morana, the stolen potion, an adult narrator, cards and the final private thought",()=>{
    const story=PROLOGUE.map(p=>p.text).join(" ");
    for(const fragment of["Сестра моей мамы", "Морана", "зелья невидимости", "спереть", "непослушным мальчиком", "уже и не ребёнок", "магические карты", "маме ничего не сказала", "попросить зелье"])expect(story).toContain(fragment);
  });
  it("stores only a separate seen flag, never a match, collection or campaign reset",()=>{
    const memory=new Map<string,string>([["lacurada.aunt-visit.v1","existing match"]]);
    vi.stubGlobal("localStorage",{getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>memory.set(key,value)});
    expect(hasSeenPrologue()).toBe(false);rememberPrologue();expect(hasSeenPrologue()).toBe(true);
    expect(memory).toEqual(new Map([["lacurada.aunt-visit.v1","existing match"],[PROLOGUE_KEY,"seen"]]));
  });
  it("continues when storage is blocked",()=>{
    vi.stubGlobal("localStorage",{getItem:()=>{throw new Error("blocked");},setItem:()=>{throw new Error("blocked");}});
    expect(hasSeenPrologue()).toBe(false);expect(()=>rememberPrologue()).not.toThrow();
  });
});
