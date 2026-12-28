import { describe, expect, it } from "vitest";
import { STARTER_DECK, cardDef, deckEntry } from "./cards";
import { CombatEngine, unitHas } from "./combatEngine";
import { ENCOUNTERS } from "./enemies";
import { cardPower } from "./sigils";
import { mulberry32 } from "./types";
import type { BoardUnit, Side } from "./types";

const quiet = { ...ENCOUNTERS[0], opening: [], deck: [] };
function create(ids = ["rusted_blade", "hero_alchemist", "hero_paladin"], seed = 19) {
  const e = new CombatEngine({ deck: ids.map(deckEntry), enemy: quiet }, mulberry32(seed));
  e.startCombat(); e.hand.push(...e.drawPile.splice(0)); return e;
}
/** Deliberately arranged unit fixtures for individual sigil interactions. */
function put(e: CombatEngine, id: string, side: Side, lane: number, bonus = 0): BoardUnit {
  const unit: BoardUnit = { ...deckEntry(id), attackBonus: bonus, uid: e.nextUid++, origin: side === "enemy" ? "enemy" : "generated", deckIndex: null, health: cardDef(id).health, direction: 1 };
  (side === "player" ? e.playerBoard : e.enemyBoard)[lane] = unit; return unit;
}
const uid = (e: CombatEngine, id: string) => e.hand.find(c => c.defId === id)!.uid;
const place = (e: CombatEngine, id: string, lane: number, sacrifices: number[] = []) => e.playCard(uid(e, id), lane, sacrifices);
const queued = (e: CombatEngine, id: string, lane: number) => { const active = e.enemyBoard[lane], u = put(e, id, "enemy", lane); e.enemyBoard[lane] = active; e.queue[lane] = u; return u; };

describe("atomic summon economy", () => {
  it("only sacrifices your board, validates the entire plan before paying, and does not bank blood", () => {
    const e = create(); const before = e.snapshot();
    expect(place(e, "rusted_blade", 0).ok).toBe(false);
    expect(e.playCard(uid(e, "rusted_blade"), 0, [uid(e, "ember")]).ok).toBe(false); // hand is not a sacrifice
    expect(e.snapshot()).toEqual(before);
    expect(place(e, "ember", 0).ok).toBe(true); const ember = e.playerBoard[0]!;
    const setup = e.snapshot();
    expect(e.playCard(uid(e, "rusted_blade"), 4, [ember.uid]).ok).toBe(false);
    expect(e.playCard(uid(e, "rusted_blade"), 0, [ember.uid, ember.uid]).ok).toBe(false);
    expect(e.playCard(uid(e, "rusted_blade"), 0, [9999]).ok).toBe(false);
    expect(e.snapshot()).toEqual(setup);
    expect(place(e, "rusted_blade", 0, [ember.uid]).ok).toBe(true);
    expect(e.bones).toBe(1); expect(e.graveyard.map(c => c.defId)).toEqual(["ember"]);
    expect(place(e, "hero_paladin", 1).ok).toBe(false);
    expect(e.playCard(ember.uid, 2).ok).toBe(false);
  });
  it("Worthy Sacrifice pays three blood, but is still just one death/bone", () => {
    const e = create(["hero_sphinx"]), goat = put(e, "hero_healer", "player", 1);
    expect(place(e, "hero_sphinx", 1, [goat.uid]).ok).toBe(true);
    expect(e.bones).toBe(1); expect(e.playerBoard[1]?.defId).toBe("hero_sphinx");
  });
  it("Many Lives supplies blood without a death, bone, or freed lane", () => {
    const e = create(), cat = put(e, "hero_fortune", "player", 0);
    expect(place(e, "rusted_blade", 0, [cat.uid]).ok).toBe(false);
    expect(place(e, "rusted_blade", 1, [cat.uid]).ok).toBe(true);
    expect(e.playerBoard[0]?.uid).toBe(cat.uid); expect(e.bones).toBe(0); expect(e.graveyard).toEqual([]);
  });
  it("bones accumulate, pay exactly the printed price, and never require sacrifices", () => {
    const e = create(["hero_gravedigger"]); e.bones = 3;
    expect(place(e, "hero_gravedigger", 2).ok).toBe(true); expect(e.bones).toBe(1);
    e.endPlayerTurn(); expect(e.bones).toBe(2); // surviving Bone Digger, no enemy
  });
  it("refuses non-sacrificable stone and full-board free placement without mutations", () => {
    const e = create(); const stone = put(e, "salt_figure", "player", 0);
    const before = e.snapshot(); expect(place(e, "rusted_blade", 0, [stone.uid]).ok).toBe(false); expect(e.snapshot()).toEqual(before);
    for (const lane of [1, 2, 3]) put(e, "hero_fortune", "player", lane);
    expect(e.canPlay(uid(e, "ember")).ok).toBe(false);
  });
});

describe("turn order, drawing and the scale", () => {
  it("keeps the hand, requires exactly one draw from a chosen pile, and never reshuffles graves", () => {
    const e = new CombatEngine({ deck: STARTER_DECK, enemy: quiet }, mulberry32(4)); e.startCombat();
    const original = e.hand.map(c => c.uid), draw = e.drawPile.length;
    e.endPlayerTurn(); expect(e.drawPending).toBe(true); expect(e.hand.map(c => c.uid)).toEqual(original);
    const before = e.snapshot(); expect(e.endPlayerTurn()).toEqual([]); expect(e.playCard(uid(e, "ember"), 0).ok).toBe(false); expect(e.snapshot()).toEqual(before);
    expect(e.draw("side").ok).toBe(true); expect(e.drawPile).toHaveLength(draw); expect(e.sideRemaining).toBe(8);
    expect(e.draw("main").ok).toBe(false); expect(e.hand).toHaveLength(5);
    e.endPlayerTurn(); expect(e.draw("main").ok).toBe(true); expect(e.drawPile).toHaveLength(draw - 1);
  });
  it("queue waits behind an occupied lane, then advances before the enemy attack", () => {
    const e = create(), active = put(e, "rusted_blade", "enemy", 0), waiting = queued(e, "pilgrim_mace", 0);
    e.endPlayerTurn(); expect(e.enemyBoard[0]?.uid).toBe(active.uid); expect(e.queue[0]?.uid).toBe(waiting.uid); expect(e.scale).toBe(-1);
    e.enemyBoard[0] = null; e.drawPending = false;
    const events = e.endPlayerTurn(); expect(e.queue[0]).toBeNull(); expect(e.snapshot().enemyBoard[0]?.uid).toBe(waiting.uid); expect(e.scale).toBe(-2);
    expect(events.findIndex(e => e.type === "summon")).toBeLessThan(events.findIndex(e => e.type === "scale"));
  });
  it("attacks left-to-right, cancels opposing direct damage, and stops immediately at five net", () => {
    const e = create(); put(e, "hero_duelist", "player", 0); put(e, "hero_archer", "enemy", 3);
    e.endPlayerTurn(); expect(e.scale).toBe(2);
    e.drawPending = false; e.scale = 4;
    const events = e.endPlayerTurn(); expect(e.phase).toBe("won"); expect(e.scale).toBe(7); expect(e.overkillTeeth).toBe(2);
    expect(events.filter(e => e.type === "strike").every(e => e.side === "player")).toBe(true);
    const won = e.snapshot(); expect(e.endPlayerTurn()).toEqual([]); expect(e.draw("side").ok).toBe(false); expect(e.snapshot()).toEqual(won);
  });
  it("overflow hits the same queued card, not the scale or an adjacent lane", () => {
    const e = create(); put(e, "hero_duelist", "player", 1); put(e, "dead_hand", "enemy", 1);
    queued(e, "hero_paladin", 1); const adjacent = queued(e, "hero_paladin", 2);
    e.endPlayerTurn(); expect(e.enemyBoard[1]?.health).toBe(1); expect(e.enemyBoard[2]?.uid).toBe(adjacent.uid);
    expect(e.scale).toBe(-2); // One hound hits the attacker; only the adjacent one hits the scale.
  });
  it("overflow that destroys a queued card never spills onward to the scale", () => {
    const e = create(); put(e, "hero_sphinx", "player", 0); put(e, "dead_hand", "enemy", 0); queued(e, "dead_hand", 0);
    e.endPlayerTurn(); expect(e.scale).toBe(0); expect(e.queue[0]).toBeNull(); expect(e.enemyBoard[0]).toBeNull();
  });
});

describe("printed sigils", () => {
  it("Airborne passes over a creature; Mighty Leap catches it", () => {
    const e = create(); put(e, "hero_angel", "player", 0); put(e, "rusted_blade", "enemy", 0);
    e.endPlayerTurn(); expect(e.scale).toBe(2); expect(e.enemyBoard[0]?.health).toBe(3); // enemy attacks creature, not reader
    const f = create(); put(f, "hero_angel", "player", 0); put(f, "hero_archer", "enemy", 0);
    f.endPlayerTurn(); expect(f.scale).toBe(0); expect(f.enemyBoard[0]).toBeNull();
  });
  it("Waterborne exposes the scale during the opposing attack", () => {
    const e = create(); put(e, "hero_mermaid", "player", 0); put(e, "rusted_blade", "enemy", 0);
    e.endPlayerTurn(); expect(e.scale).toBe(-1); expect(e.playerBoard[0]?.health).toBe(1); expect(e.enemyBoard[0]?.health).toBe(2);
  });
  it("Touch of Death needs positive damage; stone ignores death touch and stench", () => {
    const e = create(); put(e, "hero_witch", "player", 0); put(e, "hero_sphinx", "enemy", 0);
    e.endPlayerTurn(); expect(e.enemyBoard[0]).toBeNull();
    const f = create(); put(f, "hero_witch", "player", 0); put(f, "salt_figure", "enemy", 0);
    f.endPlayerTurn(); expect(f.enemyBoard[0]?.health).toBe(4);
    const g = create(); put(g, "hero_witch", "player", 0); put(g, "hero_stench", "enemy", 0);
    g.endPlayerTurn(); expect(g.enemyBoard[0]?.health).toBe(3); // 1 − 1 = 0: no attack, no death touch
    expect(g.attackAt("player", 0)).toBe(0);
  });
  it("quills return damage even from a dying defender; own deaths give bones", () => {
    const e = create(); put(e, "dead_hand", "player", 0); put(e, "hero_rose", "enemy", 0, 0);
    e.enemyBoard[0]!.health = 1; e.endPlayerTurn();
    expect(e.playerBoard[0]).toBeNull(); expect(e.enemyBoard[0]).toBeNull(); expect(e.bones).toBe(1);
  });
  it("Bone King yields four; enemy deaths yield zero without a living Scavenger", () => {
    const e = create(["rusted_blade"]); const king = put(e, "hero_necromancer", "player", 0);
    place(e, "rusted_blade", 0, [king.uid]); expect(e.bones).toBe(4);
    const f = create(); put(f, "hero_duelist", "player", 0); put(f, "dead_hand", "enemy", 0); f.endPlayerTurn(); expect(f.bones).toBe(0);
    const g = create(); put(g, "hero_duelist", "player", 0); put(g, "dead_hand", "enemy", 0); put(g, "hero_pauper", "player", 3); g.endPlayerTurn(); expect(g.bones).toBe(1);
  });
  it("living Scavengers stack on active and queued deaths, but a dead bearer stops contributing", () => {
    const e = create(); put(e, "hero_duelist", "player", 0); put(e, "dead_hand", "enemy", 0); queued(e, "dead_hand", 0);
    put(e, "hero_pauper", "player", 1); put(e, "hero_pauper", "player", 2);
    e.endPlayerTurn(); expect(e.bones).toBe(4); // Two opposing deaths × two living bearers.
    const f = create(), dying = put(f, "hero_pauper", "player", 0);
    put(f, "hero_rose", "enemy", 0); put(f, "hero_duelist", "player", 1); put(f, "dead_hand", "enemy", 1); put(f, "hero_pauper", "player", 3);
    f.endPlayerTurn(); expect(f.playerBoard[0]).toBeNull(); expect(f.graveyard.some(c => c.uid === dying.uid)).toBe(true);
    expect(f.bones).toBe(2); // Own quill death + one bone from the remaining Scavenger.
  });
  it("Unkillable returns a new UID at full health with permanent bonuses intact", () => {
    const e = create(["rusted_blade"]), roach = put(e, "hero_alchemist", "player", 0);
    roach.attackBonus = 1; roach.healthBonus = 2; roach.health = 1;
    place(e, "rusted_blade", 0, [roach.uid]);
    const copy = e.hand.find(c => c.defId === roach.defId)!;
    expect(copy.uid).not.toBe(roach.uid); expect(copy.origin).toBe("generated"); expect(copy.attackBonus).toBe(1); expect(copy.healthBonus).toBe(2);
    e.bones = 4; expect(e.playCard(copy.uid, 1).ok).toBe(true); expect(e.playerBoard[1]?.health).toBe(3);
    expect(e.graveyard.some(c => c.uid === roach.uid)).toBe(true);
  });
  it("Bifurcated omits the opposing lane; Trifurcated clips at the table edges", () => {
    const e = create(); put(e, "hero_dancer", "player", 1); const events = e.endPlayerTurn();
    expect(events.filter(e => e.type === "strike").map(e => e.targetLane)).toEqual([0, 2]); expect(e.scale).toBe(2);
    const f = create(); put(f, "hero_reader", "player", 0); const edge = f.endPlayerTurn();
    expect(edge.filter(e => e.type === "strike").map(e => e.targetLane)).toEqual([0, 1]); expect(f.scale).toBe(2);
  });
  it("Leader bonuses are live adjacency, not permanently copied attack", () => {
    const e = create(), left = put(e, "hero_captain", "player", 0), right = put(e, "hero_captain", "player", 2); put(e, "rusted_blade", "player", 1);
    expect(e.attackAt("player", 1)).toBe(3); e.playerBoard[0] = null; expect(e.attackAt("player", 1)).toBe(2); e.playerBoard[2] = null; expect(e.attackAt("player", 1)).toBe(1);
    expect(left.uid).not.toBe(right.uid);
  });
  it("Bone Digger resolves after attacks only if it survived", () => {
    const e = create(); put(e, "hero_gravedigger", "player", 0); e.endPlayerTurn(); expect(e.bones).toBe(1);
    const f = create(); put(f, "hero_gravedigger", "enemy", 0); f.endPlayerTurn(); expect(f.bones).toBe(0);
  });
  it("Sprinter moves each original unit once and reverses at a boundary", () => {
    const e = create(); const elk = put(e, "hero_steppe", "player", 3); e.endPlayerTurn();
    expect(e.playerBoard[2]?.uid).toBe(elk.uid); expect(e.playerBoard[2]?.direction).toBe(-1); expect(e.playerBoard[1]).toBeNull();
  });
  it("Brittle dies after its own attack series, not from just ringing with zero power", () => {
    const e = create(); put(e, "dead_hand", "player", 0); e.endPlayerTurn(); expect(e.playerBoard[0]).toBeNull(); expect(e.bones).toBe(1);
    const f = create(); put(f, "dead_hand", "player", 0); put(f, "hero_stench", "enemy", 0); f.endPlayerTurn(); expect(f.playerBoard[0]).not.toBeNull();
  });
  it("Burrower catches empty-lane attacks, but not flyers without Mighty Leap", () => {
    const e = create(); put(e, "rusted_blade", "player", 0); const mole = put(e, "closed_eyes", "enemy", 3); e.endPlayerTurn(); expect(e.scale).toBe(0); expect(e.enemyBoard[0]?.uid).toBe(mole.uid);
    const f = create(); put(f, "hero_angel", "player", 0); put(f, "closed_eyes", "enemy", 3); f.endPlayerTurn(); expect(f.scale).toBe(2);
    const g = create(); put(g, "hero_angel", "player", 0); const man = put(g, "ashen_shield", "enemy", 3); g.endPlayerTurn(); expect(g.scale).toBe(0); expect(g.enemyBoard[0]?.uid).toBe(man.uid);
  });
  it("Guardian reacts to a summon/queue advance, not a future queued card", () => {
    const e = create(); const hound = put(e, "hero_guardian", "player", 0); queued(e, "rusted_blade", 3);
    expect(e.playerBoard[0]?.uid).toBe(hound.uid); e.endPlayerTurn(); expect(e.playerBoard[3]?.uid).toBe(hound.uid); expect(e.scale).toBe(2);
  });
  it("Repulsive cancels strikes at the creature; flyers can pass over it", () => {
    const e = create(); put(e, "rusted_blade", "player", 0); put(e, "starvation", "enemy", 0); e.endPlayerTurn(); expect(e.enemyBoard[0]?.health).toBe(1);
    const f = create(); put(f, "hero_angel", "player", 0); put(f, "starvation", "enemy", 0); f.endPlayerTurn(); expect(f.scale).toBe(2);
  });
  it("uses the documented power assessment independently from cost", () => {
    expect(cardPower(cardDef("rusted_blade"))).toBe(5);
    expect(cardPower(cardDef("hero_reader"))).toBe(8);
    expect(cardPower(cardDef("hero_reader"), { attackBonus: 1, healthBonus: 2 })).toBe(12);
  });
});

describe("starvation and reproducibility", () => {
  it("exhaustion creates growing Starvation, with flight from five and a scale weight from nine", () => {
    const e = create(); e.drawPile = []; e.sideRemaining = 0; e.endPlayerTurn();
    expect(e.famine).toBe(1); expect(e.drawPending).toBe(false); expect(e.enemyBoard[0]?.defId).toBe("starvation");
    const f = create(); f.sideRemaining = 0; f.famine = 4; f.endPlayerTurn();
    expect(f.enemyBoard[0]?.health).toBe(5); expect(unitHas(f.enemyBoard[0]!, "airborne")).toBe(true);
    const g = create(); g.sideRemaining = 0; g.famine = 8; g.endPlayerTurn(); expect(g.scale).toBe(-1); expect(g.enemyBoard[0]?.health).toBe(9);
  });
  it("restores without RNG use and gives identical event frames for the next action", () => {
    const rng = mulberry32(42), e = new CombatEngine({ deck: STARTER_DECK, enemy: ENCOUNTERS[0] }, rng); e.startCombat();
    const savedState = rng.state, resumedRng = mulberry32(savedState), f = CombatEngine.restore(e.snapshot(), ENCOUNTERS[0], resumedRng);
    expect(resumedRng.state).toBe(savedState); expect(f.snapshot()).toEqual(e.snapshot());
    for (let i = 0; i < 4; i++) {
      expect(f.endPlayerTurn()).toEqual(e.endPlayerTurn()); expect(f.snapshot()).toEqual(e.snapshot()); expect(resumedRng.state).toBe(rng.state);
      if (e.drawPending) expect(f.draw("side")).toEqual(e.draw("side"));
    }
  });
});
