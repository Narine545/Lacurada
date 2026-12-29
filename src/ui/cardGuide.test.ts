import { describe, expect, it } from "vitest";
import { ALL_CARDS, CARDS } from "../game/cards";
import { cardGuide } from "./cardGuide";
const base = { bones: 0, blood: 0, selected: false, drawPending: false };
describe("plain-language payment help", () => {
  it("explicitly distinguishes a free card from a blood sacrifice", () => {
    const free=cardGuide(ALL_CARDS.ember,base),blood=cardGuide(CARDS.hero_huntress,base);
    expect(free.kind).toBe("free");expect(free.label).toContain("БЕЗ ЖЕРТВ");expect(free.cost).toBe("Бесплатно");
    expect(blood.kind).toBe("blood");expect(blood.label).toBe("НУЖНЫ ЖЕРТВЫ");expect(blood.cost).toBe("1 кровь");expect(blood.explanation).toContain("только после выбора линии");
  });
  it("explains bones without suggesting an unnecessary sacrifice", () => {
    const card=Object.values(CARDS).find(c=>c.costType==="bones")!;
    const insufficient=cardGuide(card,base),enough=cardGuide(card,{...base,bones:card.cost});
    expect(insufficient.label).toBe("БЕЗ ЖЕРТВ · ЗА КОСТИ");expect(insufficient.explanation).toContain("не нужно");expect(insufficient.progress).toContain("Не хватает");expect(enough.progress).toContain("достаточно");
  });
  it("shows the actual selected blood, including a Worthy Sacrifice, and mandatory draw", () => {
    const card={...CARDS.hero_huntress,cost:3};
    expect(cardGuide(card,{...base,selected:true,blood:3}).progress).toBe("Выбрано крови: 3 / 3. Теперь выбери подсвеченную линию.");
    expect(cardGuide(card,{...base,selected:true,blood:1}).progress).toContain("1 / 3");
    for(const def of[card,ALL_CARDS.ember,CARDS.hero_gravedigger])expect(cardGuide(def,{...base,drawPending:true}).progress.toLowerCase()).toMatch(/сначала.*(добор|возьми)/);
  });
});
