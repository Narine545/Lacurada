import { cardDef } from "../../src/game/cards";
import { CombatEngine, unitHas } from "../../src/game/combatEngine";
import { ENCOUNTERS } from "../../src/game/enemies";
import type { RunSnapshot } from "../../src/game/runStorage";
import type { BoardUnit, DrawPile, SeededRandom } from "../../src/game/types";
import { mulberry32 } from "../../src/game/types";

export type ReaderAction = { type: "draw"; pile: DrawPile } | { type: "play"; uid: number; lane: number; sacrifices: number[] } | { type: "bell" };

/** Test-only reader. Searches legal turns on CLONED states, never patches stats,
 * resources, live RNG, incoming cards or encounter data. It can see the seeded
 * simulation, is not shipped, and does not promise a win for every seed. */
export function planTurn(run: RunSnapshot): ReaderAction[] {
  const enemy = ENCOUNTERS[run.depthIndex];
  type State = { engine: CombatEngine; rng: SeededRandom };
  type Node = State & { actions: ReaderAction[]; score: number; resolved: State };
  const clone = (s: State): State => { const rng = mulberry32(s.rng.state); return { rng, engine: CombatEngine.restore(s.engine.snapshot(), enemy, rng) }; };
  const worth = (u: BoardUnit | null) => u ? (cardDef(u.defId).attack + u.attackBonus) * 7 + u.health + 7
    + (unitHas(u, "manyLives") ? 3 : 0) + (unitHas(u, "boneDigger") ? 2 : 0) + (unitHas(u, "airborne") ? 2 : 0) : 0;
  const value = (e: CombatEngine): number => e.phase === "won" ? 100_000 + e.overkillTeeth * 5 : e.phase === "lost" ? -100_000 + e.scale
    : e.scale * 8 + e.playerBoard.reduce((n, u) => n + worth(u), 0) - e.enemyBoard.reduce((n, u) => n + worth(u) * .8, 0)
      - e.queue.reduce((n, u) => n + worth(u) * .2, 0) + Math.min(e.bones, 8) * .4 + e.hand.length * .25;
  const result = (state: State, actions: ReaderAction[]): Node => {
    const resolved = clone(state); resolved.engine.endPlayerTurn();
    return { ...state, actions, resolved, score: value(resolved.engine) - actions.length * .01 };
  };
  const turns = (state: State, width: number): Node[] => {
    let frontier: Node[] = [];
    for (const pile of state.engine.drawPending ? ["main", "side"] as const : [null]) {
      const drawn = clone(state), actions: ReaderAction[] = [];
      if (pile) { if (!drawn.engine.draw(pile).ok) continue; actions.push({ type: "draw", pile }); }
      frontier.push(result(drawn, actions));
    }
    const all = [...frontier], seen = new Set<string>();
    for (let depth = 0; depth < 5 && frontier.length; depth++) {
      const next: Node[] = [];
      for (const node of frontier) for (const card of node.engine.hand) for (const plan of node.engine.legalPlays(card.uid)) {
        const state = clone(node); state.engine.playCard(card.uid, plan.lane, plan.sacrifices);
        const key = JSON.stringify([state.engine.playerBoard, state.engine.enemyBoard, state.engine.hand.map(c => c.uid), state.engine.bones]);
        if (seen.has(key)) continue; seen.add(key);
        next.push(result(state, [...node.actions, { type: "play", uid: card.uid, ...plan }]));
      }
      all.push(...next); frontier = next.sort((a, b) => b.score - a.score).slice(0, width);
    }
    return all.sort((a, b) => b.score - a.score).slice(0, width);
  };
  const rng = mulberry32(run.rngState), initial = { rng, engine: CombatEngine.restore(run.combat, enemy, rng) };
  const candidates = turns(initial, 8);
  for (const node of candidates) if (node.resolved.engine.phase === "player") {
    const futures = turns(node.resolved, 4);
    for (const future of futures) if (future.resolved.engine.phase === "player") {
      const third = turns(future.resolved, 2)[0];
      if (third) future.score = future.score * .3 + third.score * .65;
    }
    const next = futures.sort((a, b) => b.score - a.score)[0];
    if (next) node.score = node.score * .3 + next.score * .65;
  }
  const best = candidates.sort((a, b) => b.score - a.score)[0];
  return [...best.actions, { type: "bell" }];
}
