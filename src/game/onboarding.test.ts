import { describe, expect, it } from "vitest";
import { CombatEngine } from "./combatEngine";
import { STARTER_DECK } from "./cards";
import { ENCOUNTERS } from "./enemies";
import { mulberry32 } from "./types";

const opening = ["rusted_blade", "ashen_shield", "grave_prayer", "pilgrim_mace", "candle_crypt"];
const create = (seed: number, hand: string[] = opening) => new CombatEngine({
  playerMaxHp: 78, deckDefIds: STARTER_DECK, enemy: ENCOUNTERS[0], openingHand: hand, openingMoveId: "hug",
}, mulberry32(seed));

describe("the authored first page", () => {
  it("teaches five mechanics in a repeatable order without changing deck membership", () => {
    for (const seed of [1, 53, 1429, 9711]) {
      const engine = create(seed);
      engine.startCombat();
      expect(engine.hand.map(card => card.defId)).toEqual(opening);
      expect(engine.enemy.intent.id).toBe("hug");
      const cards = [...engine.hand, ...engine.drawPile];
      expect(cards.map(card => card.defId).sort()).toEqual([...STARTER_DECK].sort());
      expect(new Set(cards.map(card => card.uid)).size).toBe(STARTER_DECK.length);
    }
  });
  it("never creates a missing card or an extra copy for an authored draw", () => {
    const engine = create(17, ["nonexistent", ...Array(8).fill("ashen_shield")]);
    engine.startCombat();
    expect([...engine.hand, ...engine.drawPile].map(card => card.defId).sort()).toEqual([...STARTER_DECK].sort());
  });
  it("spends energy once, removes the played card, and refuses stale UIDs", () => {
    const engine = create(1); engine.startCombat();
    const uid = engine.hand[0].uid;
    expect(engine.playCard(uid).ok).toBe(true);
    expect(engine.player.energy).toBe(2); expect(engine.enemy.hp).toBe(24);
    expect(engine.playCard(uid).ok).toBe(false);
    expect(engine.player.energy).toBe(2); expect(engine.enemy.hp).toBe(24);
  });
  it("allows a shield to absorb the first intent and refreshes energy and block at dawn", () => {
    const engine = create(1); engine.startCombat();
    engine.playCard(engine.hand.find(card => card.defId === "ashen_shield")!.uid);
    expect(engine.player.block).toBe(9);
    engine.endPlayerTurn();
    expect(engine.player.hp).toBe(78); expect(engine.player.energy).toBe(3);
    expect(engine.player.block).toBe(0); expect(engine.turn).toBe(2);
  });
});
