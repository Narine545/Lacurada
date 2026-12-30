import {describe,expect,it} from "vitest";
import {speechRhythm,speechTone} from "./ConversationMotion";

describe("a spoken, coloured line — not random coloured letters",()=>{
  it("gives rules their intended warm/cold ink and keeps ordinary words cream",()=>{
    expect(speechTone("ЖЕРТВУ,")).toBe("blood");expect(speechTone("кровь")).toBe("blood");
    for(const word of["уголёк","бесплатный","подарок","чай."])expect(speechTone(word)).toBe("warm");
    for(const word of["кости","свечи","победишь","твои"])expect(speechTone(word)).toBe("cool");
    expect(speechTone("перетасую.")).toBeNull();expect(speechTone("Не торопись")).toBeNull();
  });
  it("breathes at punctuation without making a long line an unskippable wait",()=>{
    const times=speechRhythm("Тихо. Давай сыграем — я рядом.");
    expect(times[0]).toBe(0);expect(times[5]-times[4]).toBeGreaterThan(130);
    expect(times.every((t,i)=>i===0 || t>=times[i-1])).toBe(true);
    expect(Math.max(...speechRhythm("А".repeat(500)))).toBe(2800);
  });
});
