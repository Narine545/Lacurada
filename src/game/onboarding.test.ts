import { describe, expect, it } from "vitest";
import { OPENING_HAND, STARTER_DECK, cardDef, deckEntry } from "./cards";
import { CombatEngine } from "./combatEngine";
import { ENCOUNTERS } from "./enemies";
import { mulberry32 } from "./types";

const create = (seed: number, opening: readonly string[] = OPENING_HAND) => new CombatEngine({ deck: STARTER_DECK, enemy: ENCOUNTERS[0], openingHand: opening }, mulberry32(seed));

describe("the authored first four leaves", () => {
  it("opens with three distinct main cards and one side-deck ember without changing membership", () => {
    for (const seed of [0, 1, 53, 1429, 9711, 0xffffffff]) {
      const e = create(seed); e.startCombat();
      expect(e.hand.map(c => c.defId)).toEqual([...OPENING_HAND, "ember"]);
      expect(e.sideRemaining).toBe(9); expect(e.drawPending).toBe(false); expect(e.queue[1]?.defId).toBe("pilgrim_mace");
      expect([...e.hand, ...e.drawPile].filter(c => c.origin === "main").map(c => c.defId).sort()).toEqual(STARTER_DECK.map(c => c.defId).sort());
      expect(e.startCombat()).toEqual([]); expect(e.hand).toHaveLength(4);
    }
  });
  it("does not invent absent cards or extra duplicates for an authored draw", () => {
    const e = create(17, ["missing", ...Array(8).fill("hero_huntress")]); e.startCombat();
    const main = [...e.hand, ...e.drawPile].filter(c => c.origin === "main");
    expect(main.map(c => c.defId).sort()).toEqual(STARTER_DECK.map(c => c.defId).sort());
    expect(new Set(main.map(c => c.uid)).size).toBe(STARTER_DECK.length);
  });
  it("teaches free summon, selected sacrifice, replacement and a visible enemy arrival", () => {
    const e = create(1); e.startCombat(); const ember = e.hand.find(c => c.defId === "ember")!, huntress = e.hand[0];
    expect(e.playCard(ember.uid, 1).ok).toBe(true); const before = e.snapshot();
    expect(e.canPlay(huntress.uid, 1, [ember.uid]).ok).toBe(true); expect(e.snapshot()).toEqual(before); // planning pays nothing
    expect(e.playCard(huntress.uid, 1, [ember.uid]).ok).toBe(true); expect(e.bones).toBe(1);
    expect(e.playCard(huntress.uid, 1, [ember.uid]).ok).toBe(false);
    e.endPlayerTurn(); expect(e.enemyBoard[1]?.defId).toBe("pilgrim_mace"); expect(e.playerBoard[1]?.health).toBe(2); expect(e.scale).toBe(1);
    expect(e.drawPending).toBe(true); expect(e.hand).toHaveLength(2);
  });
  it("uses Fair Hand on later deals without inventing a cheap card in an all-expensive deck", () => {
    for (const cheap of ["hero_huntress", "thief_dagger"]) for (let seed = 0; seed < 100; seed++) {
      const deck = [cheap, "hero_sphinx", "hero_king", "hero_alchemist", "hero_paladin", "hero_crowqueen"].map(deckEntry);
      const e = new CombatEngine({ deck, enemy: ENCOUNTERS[1] }, mulberry32(seed)); e.startCombat();
      expect(e.hand.slice(0, 3).some(c => { const d = cardDef(c.defId); return d.costType === "free" || d.costType === "blood" && d.cost === 1; })).toBe(true);
      expect([...e.hand, ...e.drawPile].filter(c => c.origin === "main").map(c => c.defId).sort()).toEqual(deck.map(c => c.defId).sort());
    }
    const expensive = new CombatEngine({ deck: ["hero_king", "hero_sphinx", "hero_paladin"].map(deckEntry), enemy: ENCOUNTERS[0] }, mulberry32(1));
    expensive.startCombat(); expect(expensive.hand.slice(0, 3).map(c => c.defId).sort()).toEqual(["hero_king", "hero_sphinx", "hero_paladin"].sort());
  });
  it("an idle reader can genuinely lose at five negative net damage", () => {
    const e = create(4242); e.startCombat();
    for (let turn = 0; turn < 20 && e.phase === "player"; turn++) { if (e.drawPending) e.draw(e.drawPile.length ? "main" : "side"); e.endPlayerTurn(); }
    expect(e.phase).toBe("lost"); expect(e.scale).toBeLessThanOrEqual(-5);
  });
});
