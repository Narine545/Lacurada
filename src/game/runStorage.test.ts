import { describe, expect, it } from "vitest";
import { CombatEngine } from "./combatEngine";
import { STARTER_DECK } from "./cards";
import { ENCOUNTERS } from "./enemies";
import { mulberry32 } from "./types";
import { RUN_FORMAT, RUN_SAVE_KEY, parseRun, readRun, writeRun, type RunSnapshot } from "./runStorage";

function fixture(): RunSnapshot {
  const rng = mulberry32(0xffffffff);
  const engine = new CombatEngine({ playerMaxHp: 78, deckDefIds: STARTER_DECK, enemy: ENCOUNTERS[0] }, rng);
  engine.startCombat();
  return { ...RUN_FORMAT, seed: 0xffffffff, rngState: rng.state, stage: "combat", depthIndex: 0,
    runDeck: [...STARTER_DECK], playerHp: 78, playerMaxHp: 78, kills: 0, turnsPlayed: 1, rewardIds: [], combat: engine.snapshot() };
}

describe("the versioned run print", () => {
  it("round-trips the complete state, strips unknown fields and detaches references", () => {
    const original = fixture();
    let encoded = "";
    const storage = { getItem: () => encoded || null, setItem: (_key: string, value: string) => { encoded = value; } };
    expect(readRun(storage)).toEqual({ run: null });
    expect(writeRun(original, storage)).toBe(true);
    expect(readRun(storage).run).toEqual(original);
    const extra = { ...original, unknown: "ignore", combat: { ...original.combat, player: { ...original.combat.player, html: "<script>" } } };
    const parsed = parseRun(extra)!;
    expect(parsed).toEqual(original);
    parsed.combat.hand[0].defId = "cinnabar_vow";
    parsed.combat.player.status.rot = 99;
    expect(original.combat.hand[0].defId).not.toBe("cinnabar_vow");
    expect(original.combat.player.status.rot).toBe(0);
  });

  it("rejects corrupt, incompatible and internally inconsistent snapshots as a whole", () => {
    const corrupt: ((run: RunSnapshot) => void)[] = [
      r => { r.version = 99 as 1; }, r => { r.rules = "obsolete" as typeof r.rules; },
      r => { r.seed = -1; }, r => { r.rngState = 0x100000000; }, r => { r.depthIndex = 8; },
      r => { r.combat.player.hp = NaN; }, r => { r.combat.player.maxHp = 84; },
      r => { r.combat.player.status.rot = -1; }, r => { r.combat.enemy.intentId = "forged"; },
      r => { r.combat.enemy.defId = ENCOUNTERS[1].id; }, r => { r.combat.hand[0].defId = "missing"; },
      r => { r.combat.hand[0].uid = r.combat.hand[1].uid; }, r => { r.combat.hand.pop(); },
      r => { r.combat.hand[0].defId = "cinnabar_vow"; }, r => { r.stage = "reward"; },
      r => { r.combat.phase = "enemy"; }, r => { r.kills = 1; }, r => { r.rewardIds = ["rusted_blade"]; },
      r => { r.stage = "interlude"; }, r => { r.combat.enemy.hp = 0; },
    ];
    for (const change of corrupt) { const run = fixture(); change(run); expect(parseRun(run), change.toString()).toBeNull(); }
    for (const value of [null, undefined, [], {}, "", false]) expect(parseRun(value)).toBeNull();
  });

  it("fails safely for broken JSON, oversized records and unavailable/quota-limited storage", () => {
    const raw = (text: string) => ({ getItem: () => text, setItem() {} });
    expect(readRun(raw("{broken"))).toEqual({ run: null, issue: "invalid" });
    expect(readRun(raw(" ".repeat(100_001)))).toEqual({ run: null, issue: "invalid" });
    const denied = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("quota"); } };
    expect(readRun(denied)).toEqual({ run: null, issue: "unavailable" });
    expect(writeRun(fixture(), denied)).toBe(false);
    let key = "";
    writeRun(fixture(), { getItem: () => null, setItem: k => { key = k; } });
    expect(key).toBe(RUN_SAVE_KEY);
  });
});

describe("a deterministic continuation, not a re-rolled combat", () => {
  it("resumes the mulberry stream from its exact uint32 state, including seed zero", () => {
    for (const seed of [0, 1, 4242, 0xffffffff]) {
      const rng = mulberry32(seed);
      for (let i = 0; i < 57; i++) rng();
      const resumed = mulberry32(rng.state);
      for (let i = 0; i < 150; i++) expect(resumed()).toBe(rng());
    }
  });

  it("can be serialized after every action and still match untouched play across repeated reshuffles", () => {
    const enemy = { ...ENCOUNTERS[7], hp: 9999 };
    const rng = mulberry32(719);
    const continuous = new CombatEngine({ playerMaxHp: 9999, deckDefIds: STARTER_DECK, enemy }, rng);
    continuous.startCombat();
    let resumedRng = mulberry32(rng.state);
    let resumed = CombatEngine.restore(JSON.parse(JSON.stringify(continuous.snapshot())), enemy, resumedRng);
    let reshuffles = 0;
    for (let i = 0; i < 130; i++) {
      const card = continuous.hand.find(card => continuous.canPlay(card.uid).ok);
      const expected = card ? continuous.playCard(card.uid).events : continuous.endPlayerTurn();
      const actual = card ? resumed.playCard(card.uid).events : resumed.endPlayerTurn();
      reshuffles += expected.filter(event => event.type === "reshuffle").length;
      expect(actual).toEqual(expected);
      expect(resumed.snapshot()).toEqual(continuous.snapshot());
      expect(resumedRng.state).toBe(rng.state);
      resumedRng = mulberry32(resumedRng.state);
      resumed = CombatEngine.restore(JSON.parse(JSON.stringify(resumed.snapshot())), enemy, resumedRng);
    }
    expect(reshuffles).toBeGreaterThanOrEqual(3);
  });

  it("applies printed draw rules and the new vow without duplicating an exhausted page", () => {
    const deck = [...STARTER_DECK, "cinnabar_vow"];
    const engine = new CombatEngine({ playerMaxHp: 78, deckDefIds: deck, enemy: ENCOUNTERS[0],
      openingHand: ["grave_prayer", "candle_crypt", "cinnabar_vow", "rusted_blade", "ashen_shield"] }, mulberry32(19));
    engine.startCombat();
    const play = (id: string) => engine.playCard(engine.hand.find(card => card.defId === id)!.uid);
    expect(play("grave_prayer").events.find(event => event.type === "draw")?.amount).toBe(2);
    expect(engine.hand).toHaveLength(6);
    expect(play("candle_crypt").events.find(event => event.type === "draw")?.amount).toBe(1);
    expect(engine.hand).toHaveLength(6);
    play("cinnabar_vow");
    expect(engine.player.status.strength).toBe(2); expect(engine.player.hp).toBe(75);
    expect(engine.exhaustPile.map(card => card.defId)).toEqual(["candle_crypt", "cinnabar_vow"]);
    play("rusted_blade"); expect(engine.enemy.hp).toBe(22);
    const cards = [...engine.hand, ...engine.drawPile, ...engine.discardPile, ...engine.exhaustPile];
    expect(cards.map(card => card.defId).sort()).toEqual([...deck].sort());
    expect(new Set(cards.map(card => card.uid)).size).toBe(deck.length);
  });
});
