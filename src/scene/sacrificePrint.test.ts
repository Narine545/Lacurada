import {describe,expect,it} from "vitest";
import {ALL_CARDS} from "../game/cards";
import type {BoardUnit} from "../game/types";
import {sacrificePrint} from "./sacrificePrint";
const unit=(defId:string):BoardUnit=>({defId,uid:1,origin:"main",deckIndex:0,attackBonus:0,healthBonus:0,health:1,direction:1});
describe("marks printed directly on table cards",()=>{
  it("only appears during blood payment, and visibly distinguishes a marked sacrifice",()=>{
    expect(sacrificePrint(unit("ember"),false,true)).toBeUndefined();
    expect(sacrificePrint(unit("ember"),true,false)).toEqual({state:"available",blood:1,retained:false});
    expect(sacrificePrint(unit("ember"),true,true)?.state).toBe("marked");
  });
  it("uses real Worthy Sacrifice/Many Lives rules and marks a forbidden sacrifice",()=>{
    for(const card of Object.values(ALL_CARDS)){
      const mark=sacrificePrint(unit(card.id),true,true)!;
      if(!card.sacrificable){expect(mark).toEqual({state:"locked",blood:0,retained:false});continue;}
      expect(mark.blood).toBe(card.sigils.includes("worthySacrifice")?3:1);expect(mark.retained).toBe(card.sigils.includes("manyLives"));
    }
  });
});
