import { describe, expect, it } from "vitest";
import { CombatEngine } from "./combatEngine";
import { OPENING_HAND, STARTER_DECK, deckEntry, rollMarket, rollRewards } from "./cards";
import { ENCOUNTERS } from "./enemies";
import { mulberry32 } from "./types";
import { LEGACY_SAVE_KEY, RUN_FORMAT, RUN_SAVE_KEY, parseRun, readRun, writeRun, type RunSnapshot } from "./runStorage";

function fixture(started = true): RunSnapshot {
  const rng = mulberry32(0xffffffff), e = new CombatEngine({ deck: STARTER_DECK, enemy: ENCOUNTERS[0], openingHand: OPENING_HAND }, rng);
  if (started) e.startCombat();
  return { ...RUN_FORMAT, seed: 0xffffffff, rngState: rng.state, stage: started ? "combat" : "interlude", depthIndex: 0,
    runDeck: structuredClone([...STARTER_DECK]), teeth: 0, kills: 0, turnsPlayed: started ? 1 : 0, rewardIds: [], marketIds: [], combat: e.snapshot() };
}

describe("versioned, conservative lane persistence", () => {
  it("round-trips the complete state, strips unknown fields and detaches references", () => {
    const original = fixture(); let raw = "";
    const store = { getItem: () => raw || null, setItem: (_key: string, value: string) => { raw = value; } };
    expect(readRun(store)).toEqual({ run: null }); expect(writeRun(original, store)).toBe(true); expect(readRun(store).run).toEqual(original);
    const extra = { ...original, html: "ignore", combat: { ...original.combat, injected: 99, hand: original.combat.hand.map(c => ({ ...c, ignored: 2 })) } };
    const parsed = parseRun(extra)!; expect(parsed).toEqual(original);
    parsed.combat.hand[0].attackBonus = 9; parsed.combat.queue[1]!.health = 1; parsed.runDeck[0].healthBonus = 2;
    expect(original.combat.hand[0].attackBonus).toBe(0); expect(original.combat.queue[1]!.health).toBe(2); expect(original.runDeck[0].healthBonus).toBe(0);
  });
  it("rejects corrupt, forged and internally inconsistent states as a whole", () => {
    const mutations: ((r: RunSnapshot) => void)[] = [
      r => { r.version = 99 as 2; }, r => { r.rules = "old" as typeof r.rules; }, r => { r.seed = -1; }, r => { r.rngState = 0x100000000; },
      r => { r.depthIndex = 8; }, r => { r.combat.scale = NaN; }, r => { r.combat.bones = -1; }, r => { r.combat.enemyId = "forged"; },
      r => { r.combat.queue[1]!.health = 99; }, r => { r.combat.queue[1]!.health = 0; }, r => { r.combat.queue[1]!.direction = 3 as 1; },
      r => { r.combat.hand[0].defId = "missing"; }, r => { r.combat.hand[0].uid = r.combat.hand[1].uid; }, r => { r.combat.hand.pop(); },
      r => { r.combat.hand[0].defId = "cinnabar_vow"; }, r => { r.combat.hand[0].deckIndex = 2; }, r => { r.combat.hand[0].attackBonus++; },
      r => { r.combat.nextUid = 1; }, r => { r.combat.sideRemaining++; }, r => { r.combat.hand[3].origin = "enemy"; },
      r => { r.combat.playerBoard[0] = r.combat.queue[1]; r.combat.queue[1] = null; },
      r => { r.combat.phase = "enemy"; }, r => { r.combat.phase = "won"; }, r => { r.stage = "reward"; }, r => { r.stage = "interlude"; },
      r => { r.kills = 1; }, r => { r.combat.started = false; }, r => { r.combat.scale = 5; }, r => { r.combat.enemyDeck = ["ember"]; },
      r => { r.rewardIds = ["rusted_blade"]; }, r => { r.marketIds = ["rusted_blade"]; }, r => { r.runDeck[0].attackBonus = -1; },
    ];
    for (const mutation of mutations) { const r = fixture(); mutation(r); expect(parseRun(r), mutation.toString()).toBeNull(); }
    for (const v of [null, undefined, [], {}, "", false]) expect(parseRun(v)).toBeNull();
  });
  it("validates an undealt interlude and rejects pretending a started combat is one", () => {
    const r = fixture(false); expect(parseRun(r)).toEqual(r); r.combat.drawPending = true; expect(parseRun(r)).toBeNull();
  });
  it("preserves generated Unkillable copies without confusing them with original deck membership", () => {
    const rng = mulberry32(22), deck = ["hero_alchemist", "rusted_blade", "hero_reader"].map(deckEntry);
    const e = new CombatEngine({ deck, enemy: ENCOUNTERS[0] }, rng); e.startCombat(); e.bones = 4;
    const roach = e.hand.find(c => c.defId === "hero_alchemist")!, blade = e.hand.find(c => c.defId === "rusted_blade")!;
    e.playCard(roach.uid, 0); e.playCard(blade.uid, 0, [roach.uid]);
    const r = { ...fixture(), seed: 22, rngState: rng.state, runDeck: deck, combat: e.snapshot() };
    expect(r.combat.hand.some(c => c.origin === "generated")).toBe(true); expect(parseRun(r)).toEqual(r);
    const clone = structuredClone(r); clone.combat.hand.find(c => c.origin === "generated")!.origin = "main"; expect(parseRun(clone)).toBeNull();
  });
  it("checks terminal scale, overkill, reward rarity and stage accounting", () => {
    const r = fixture(); r.stage = "reward"; r.kills = 1; r.teeth = 2; r.combat.scale = 7; r.combat.overkillTeeth = 2; r.combat.phase = "won";
    const rng = mulberry32(r.rngState); r.rewardIds = rollRewards(rng).map(c => c.id); r.marketIds = rollMarket(rng); r.rngState = rng.state;
    expect(parseRun(r)).toEqual(r);
    const forged = structuredClone(r); forged.marketIds[2] = "rusted_blade"; expect(parseRun(forged)).toBeNull();
    const wrong = structuredClone(r); wrong.combat.overkillTeeth = 1; expect(parseRun(wrong)).toBeNull();
    r.stage = "won"; expect(parseRun(r)).toBeNull(); // Only the eighth guardian ends the book.
  });
  it("archives an old energy/HP save once instead of silently reinterpreting it", () => {
    const raw = JSON.stringify({ version: 1, rules: "cinnabar-1", playerHp: 78 }), values = new Map([[RUN_SAVE_KEY, raw]]);
    const store = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    expect(readRun(store)).toEqual({ run: null, issue: "legacy" }); expect(values.get(LEGACY_SAVE_KEY)).toBe(raw);
    values.set(RUN_SAVE_KEY, JSON.stringify({ version: 1, other: true })); readRun(store); expect(values.get(LEGACY_SAVE_KEY)).toBe(raw);
    writeRun(fixture(), store); expect(readRun(store).run?.version).toBe(2); expect(values.get(LEGACY_SAVE_KEY)).toBe(raw);
  });
  it("fails safely for broken JSON, oversized entries and unavailable/quota-limited storage", () => {
    const store = (raw: string) => ({ getItem: () => raw, setItem() {} });
    expect(readRun(store("{broken"))).toEqual({ run: null, issue: "invalid" }); expect(readRun(store(" ".repeat(1_000_001)))).toEqual({ run: null, issue: "invalid" });
    const denied = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("quota"); } };
    expect(readRun(denied)).toEqual({ run: null, issue: "unavailable" }); expect(writeRun(fixture(), denied)).toBe(false);
  });
});

describe("exact deterministic continuation", () => {
  it("resumes the uint32 RNG stream including seed zero", () => {
    for (const seed of [0, 1, 4242, 0xffffffff]) { const a = mulberry32(seed); for (let i = 0; i < 57; i++) a(); const b = mulberry32(a.state); for (let i = 0; i < 150; i++) expect(b()).toBe(a()); }
  });
  it("can be serialized after every summon, sacrifice, bell and draw without re-dealing or re-rolling", () => {
    const rng = mulberry32(719), e = new CombatEngine({ deck: STARTER_DECK, enemy: ENCOUNTERS[0], openingHand: OPENING_HAND }, rng); e.startCombat();
    let rng2 = mulberry32(rng.state), f = CombatEngine.restore(e.snapshot(), ENCOUNTERS[0], rng2);
    const actions = [(x: CombatEngine) => x.playCard(x.hand.find(c => c.defId === "ember")!.uid, 1),
      (x: CombatEngine) => x.playCard(x.hand.find(c => c.defId === "hero_huntress")!.uid, 1, [x.playerBoard[1]!.uid]),
      (x: CombatEngine) => x.endPlayerTurn(), (x: CombatEngine) => x.draw("side"),
      (x: CombatEngine) => x.playCard(x.hand.find(c => c.defId === "ember")!.uid, 0), (x: CombatEngine) => x.endPlayerTurn()];
    for (const action of actions) {
      expect(action(f)).toEqual(action(e)); expect(f.snapshot()).toEqual(e.snapshot()); expect(rng2.state).toBe(rng.state);
      const envelope = { ...fixture(), seed: 719, rngState: rng.state, turnsPlayed: e.turn, combat: e.snapshot() };
      expect(parseRun(envelope)).toEqual(envelope);
      rng2 = mulberry32(rng2.state); f = CombatEngine.restore(JSON.parse(JSON.stringify(f.snapshot())), ENCOUNTERS[0], rng2);
    }
  });
});
