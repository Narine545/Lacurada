import { describe, expect, it } from "vitest";
import { REWARD_POOL, STARTER_DECK } from "./cards";
import { ENCOUNTERS } from "./enemies";
import { CombatEngine } from "./combatEngine";
import { mulberry32 } from "./types";

/** Naive auto-player: plays affordable cards left-to-right, ends turn. */
function autoPlay(seed: number, verbose = false): { won: number; lost: number } {
  let won = 0, lost = 0;
  const rng = mulberry32(seed);
  let hp = 78;
  const deck = [...STARTER_DECK];
  for (const enemyDef of ENCOUNTERS) {
    const engine = new CombatEngine({ playerMaxHp: hp, deckDefIds: deck, enemy: enemyDef }, rng);
    engine.startCombat();
    let guard = 0;
    while (engine.phase === "player" && guard++ < 200) {
      let played = true;
      while (played) {
        played = false;
        const card = engine.hand.find((c) => engine.canPlay(c.uid).ok);
        if (card) { engine.playCard(card.uid); played = true; }
        if (engine.phase !== "player") break;
      }
      if (engine.phase === "player") engine.endPlayerTurn();
    }
    if (verbose) console.log(enemyDef.id, engine.phase === "won" ? "WIN" : "LOSS", `hp=${engine.player.hp}`);
    if (engine.phase === "won") {
      won++;
      hp = Math.min(78, engine.player.hp + 10);
      // simulated reward: take a random card (real players choose the best of three)
      deck.push(REWARD_POOL[Math.floor(rng() * REWARD_POOL.length)].id);
    }
    else { lost++; break; }
  }
  return { won, lost };
}

describe("LACURADA run balance", () => {
  it("starter run is winnable across many seeds", () => {
    let totalWins = 0;
    let bossReached = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const r = autoPlay(seed * 7919 + 13);
      totalWins += r.won;
      if (r.won >= 7) bossReached++;
    }
    // a random player should usually clear the early depths and many runs the boss
    expect(bossReached).toBeGreaterThanOrEqual(6);
    expect(totalWins / 24).toBeGreaterThan(4.5);
  });

  it("engine is deterministic for a seed", () => {
    const a = autoPlay(4242);
    const b = autoPlay(4242);
    expect(a).toEqual(b);
  });

  it("every encounter can be beaten in isolation with a full-hp reader", () => {
    for (const def of ENCOUNTERS) {
      let wins = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const rng = mulberry32(seed * 31 + def.hp);
        // a "built" deck, as a reader would have after several rewards
        const built = [...STARTER_DECK, "immortal_blade", "reader_devour", "dead_sun",
          "necropolis_bell", "deep_prayer", "flame_watch", "ash_to_ash", "bone_to_bone"];
        const engine = new CombatEngine(
          { playerMaxHp: 90, deckDefIds: built, enemy: def },
          rng,
        );
        engine.startCombat();
        let guard = 0;
        while (engine.phase === "player" && guard++ < 300) {
          let played = true;
          while (played) {
            played = false;
            const card = engine.hand.find((c) => engine.canPlay(c.uid).ok);
            if (card) { engine.playCard(card.uid); played = true; }
            if (engine.phase !== "player") break;
          }
          if (engine.phase === "player") engine.endPlayerTurn();
        }
        if (engine.phase === "won") wins++;
      }
      expect(wins, `${def.id} should be beatable`).toBeGreaterThanOrEqual(5);
    }
  });
});
