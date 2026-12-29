import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HudCallbacks, RewardActions, RewardOffer } from "../ui/Hud";
import type { TableScene } from "../scene/TableScene";
import type { DungeonSynth } from "../audio/DungeonSynth";
import type { CombatEngine } from "./combatEngine";
import type { DeckEntry, EnemyDef, GameEvent } from "./types";
import type { DepthInfo } from "./enemies";
import { STARTER_DECK } from "./cards";
import { ENCOUNTERS } from "./enemies";
import { LacuradaGame } from "./LacuradaGame";
import { readRun } from "./runStorage";
import { planTurn, type ReaderAction } from "../../tests/support/reader";

type Reward = { offer: RewardOffer; actions: RewardActions };
type Outcome = { won: boolean; stats: string[]; restart: (seed?: number) => void };
const view = vi.hoisted(() => ({
  callbacks: null as HudCallbacks | null, engine: null as CombatEngine | null, overlay: false,
  reward: null as Reward | null, next: null as (() => void) | null, outcome: null as Outcome | null,
  chapters: [] as string[], pile: [] as DeckEntry[], syncCount: 0, events: [] as GameEvent[],
  motionWait: null as Promise<void> | null, restart: null as ((seed: number) => void) | null,
  seed: 0, saved: false, bestiary: 0,
}));

// Only presentation is replaced. Tests use the real director, catalogue,
// encounters, action validation, rewards, save parser and RNG throughout.
vi.mock("../ui/Hud", () => ({
  Hud: class {
    constructor(callbacks: HudCallbacks) { view.callbacks = callbacks; }
    get hasOverlay() { return view.overlay; }
    sync(engine: CombatEngine) { view.engine = engine; view.syncCount++; }
    showReward(offer: RewardOffer, actions: RewardActions) { view.overlay = true; view.reward = { offer, actions }; }
    showInterlude(depth: DepthInfo, _enemy: EnemyDef, next: () => void) { view.overlay = true; view.chapters.push(depth.place); view.next = next; }
    showGameOver(won: boolean, _sub: string, stats: string[], restart: Outcome["restart"]) { view.overlay = true; view.outcome = { won, stats, restart }; }
    showDeck(entries: DeckEntry[]) { view.pile = entries; }
    showBestiary() { view.overlay = true; view.bestiary++; }
    showHelp() { view.overlay = true; }
    hideOverlays() { view.overlay = false; }
    clearHandInstant() {} freezeHand() {} setTableProjection() {}
    setRunInfo(seed: number, saved: boolean) { view.seed = seed; view.saved = saved; }
    confirmRestart(_seed: number, restart: (seed: number) => void) { view.restart = restart; }
    whenHandSettled() { return Promise.resolve(); }
    animateEvent(event: GameEvent) { view.events.push(event); return view.motionWait ?? Promise.resolve(); }
    projectLane() { return { x: 0, y: 0 }; }
    setMusicMuted() {} clearLog() {} log() {} hideTooltip() {} setHint() {} floatText() {} hurtFlash() {}
    dispose() { view.overlay = false; view.reward = null; view.next = null; view.outcome = null; }
  },
}));

function presentation() {
  const table = {
    engine: { getRenderingCanvas: () => ({ style: { cursor: "default" } }) },
    setHand: vi.fn(), setHandHover: vi.fn(), setHandCardVisible: vi.fn(), setView: vi.fn(), setInteraction: vi.fn(), cardLanded: vi.fn(),
    setPlacementMode: vi.fn(), setPiles: vi.fn(), setScale: vi.fn(), whenViewSettled: vi.fn(async () => {}), pulsePile: vi.fn(), ringBell: vi.fn(),
    setDepth: vi.fn(), setTargeting: vi.fn(), setEnemyHover: vi.fn(), hideDefeatedEnemy: vi.fn(),
    spawnEnemy: vi.fn(async (_enemy: EnemyDef) => {}), enemyHitAnim: vi.fn(async () => {}),
    enemyDeathAnim: vi.fn(async () => {}), playerHitAnim: vi.fn(),
  };
  const audio = {
    muted: true, intensity: 0, start: vi.fn(), setMuted(value: boolean) { this.muted = value; },
    draw() {}, select() {}, error() {}, playCard() {}, blockedHit() {}, hit() {}, playerHurt() {},
    rotSfx() {}, reward() {}, enemyDie() {}, playerDie() {}, victory() {},
  };
  const game = new LacuradaGame(table as unknown as TableScene, audio as unknown as DungeonSynth);
  return { game, table, audio };
}
const flush = () => vi.runAllTimersAsync();
async function start(game: LacuradaGame) { const started = game.start(); await flush(); await started; }
const engine = () => view.engine!;
const callbacks = () => view.callbacks!;
const saved = () => { const run = readRun().run; expect(run, "every checkpoint must parse").not.toBeNull(); return run!; };
async function execute(game: LacuradaGame, action: ReaderAction) {
  if (action.type === "draw") callbacks().onDraw(action.pile);
  else if (action.type === "bell") callbacks().onEndTurn();
  else { game.onCardClicked(action.uid); for (const uid of action.sacrifices) game.onSacrifice(uid); game.onPlace(action.lane); }
  await flush(); saved();
}
async function firstVictory(game: LacuradaGame) {
  for (let turn = 0; turn < 20 && saved().stage === "combat"; turn++) for (const action of planTurn(saved())) await execute(game, action);
  expect(saved().stage).toBe("reward"); expect(view.reward).not.toBeNull();
}
let current: LacuradaGame | undefined;
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(4242);
  vi.stubGlobal("window", { addEventListener: vi.fn() });
  const memory = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => memory.set(key, value) });
  vi.stubGlobal("document", { body: { classList: { contains: () => false } } });
  Object.assign(view, { callbacks: null, engine: null, overlay: false, reward: null, next: null, outcome: null, chapters: [], pile: [], syncCount: 0, events: [], motionWait: null, restart: null, seed: 0, saved: false, bestiary: 0 });
});
afterEach(() => { current?.dispose(); current = undefined; vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("four-lane run director", () => {
  it("starts muted, shows the actual deck, and inspecting the seated opponent never pays a summon", async () => {
    const { game, audio, table } = presentation(); current = game; await start(game);
    expect(audio.start).not.toHaveBeenCalled(); expect(engine().hand).toHaveLength(4);
    callbacks().onDeck(); expect(view.pile).toEqual(STARTER_DECK);
    callbacks().onGraveyard(); expect(view.pile).toEqual([]);
    const before = saved(); game.onCardClicked(engine().hand[3].uid); game.onEnemyClicked(); await flush();
    expect(saved()).toEqual(before); expect(view.bestiary).toBe(1); expect(table.setTargeting).toHaveBeenLastCalledWith(false);
  });
  it("plans sacrifices without payment, cancels freely, then pays and places exactly once", async () => {
    const { game } = presentation(); current = game; await start(game);
    const ember = engine().hand[3], huntress = engine().hand[0];
    await execute(game, { type: "play", uid: ember.uid, lane: 1, sacrifices: [] });
    const before = saved(); game.onCardClicked(huntress.uid); game.onSacrifice(ember.uid); expect(saved()).toEqual(before);
    game.onSacrifice(ember.uid); expect(saved()).toEqual(before); game.onSacrifice(ember.uid);
    game.onPlace(1); game.onPlace(1); game.onSacrifice(ember.uid); game.onCardClicked(huntress.uid); await flush();
    expect(engine().bones).toBe(1); expect(engine().playerBoard[1]?.uid).toBe(huntress.uid); expect(engine().graveyard).toHaveLength(1);
    expect(engine().hand).toHaveLength(2); expect(saved().combat).toEqual(engine().snapshot());
    callbacks().onGraveyard(); expect(view.pile.map(c => c.defId)).toEqual(["ember"]);
  });
  it("checkpoints a paid summon before waiting for the overhead camera, keeping the view overhead through the flight", async () => {
    const { game, table } = presentation(); current = game; await start(game);
    let release!: () => void; const camera = new Promise<void>(resolve => { release = resolve; });
    table.whenViewSettled.mockReturnValueOnce(camera);
    const ember = engine().hand[3]; game.onCardClicked(ember.uid); game.onPlace(2);
    expect(saved().combat.playerBoard[2]?.uid).toBe(ember.uid);
    expect(saved().combat.hand).toHaveLength(3);
    expect(view.events.some(event => event.type === "summon")).toBe(false);
    expect(table.setPlacementMode).toHaveBeenLastCalledWith(true);
    release(); await flush();
    expect(view.events.filter(event => event.type === "summon")).toHaveLength(1);
    expect(table.setPlacementMode).toHaveBeenLastCalledWith(false);
    expect(saved().combat).toEqual(engine().snapshot());
  });
  it("requires a draw, ignores repeated draws/bells, and preserves the remaining hand", async () => {
    const { game } = presentation(); current = game; await start(game);
    const hand = engine().hand.map(c => c.uid); callbacks().onEndTurn(); callbacks().onEndTurn(); await flush();
    expect(engine().turn).toBe(2); expect(engine().hand.map(c => c.uid)).toEqual(hand);
    const before = saved(); callbacks().onEndTurn(); game.onCardClicked(hand[3]); game.onPlace(0); await flush(); expect(saved()).toEqual(before);
    callbacks().onDraw("side"); callbacks().onDraw("main"); await flush(); expect(engine().hand).toHaveLength(5); expect(engine().sideRemaining).toBe(8); expect(engine().drawPile).toHaveLength(5);
  });
  it("checkpoints a summon before animation and restores it once without stale presentation writing back", async () => {
    const { game } = presentation(); current = game; await start(game);
    let finish!: () => void; view.motionWait = new Promise<void>(resolve => { finish = resolve; });
    const ember = engine().hand[3]; game.onCardClicked(ember.uid); game.onPlace(0);
    const committed = saved(); expect(committed.combat.playerBoard[0]?.uid).toBe(ember.uid); expect(committed.combat.hand).toHaveLength(3);
    game.dispose(); view.motionWait = null;
    const resumed = presentation(); current = resumed.game; await start(resumed.game);
    const syncs = view.syncCount; expect(engine().snapshot()).toEqual(committed.combat);
    finish(); await flush(); expect(view.syncCount).toBe(syncs); expect(saved()).toEqual(committed);
    resumed.game.onCardClicked(ember.uid); resumed.game.onPlace(2); await flush(); expect(saved()).toEqual(committed);
  });
  it("keeps reward rolls and atomically constructs the upgraded next deck before loading its apparition", async () => {
    const { game } = presentation(); current = game; await start(game); await firstVictory(game);
    const reward = saved(); game.dispose(); const resumed = presentation(); current = resumed.game; await start(resumed.game);
    expect(view.reward!.offer.choices.map(c => c.id)).toEqual(reward.rewardIds); expect(view.reward!.offer.market.map(c => c.id)).toEqual(reward.marketIds); expect(saved()).toEqual(reward);
    resumed.table.spawnEnemy.mockReturnValueOnce(new Promise<void>(() => {}));
    const stale = view.reward!.actions; view.overlay = false; stale.upgrade(0, "health");
    const interlude = saved(); expect(interlude.stage).toBe("interlude"); expect(interlude.depthIndex).toBe(1); expect(interlude.runDeck[0].healthBonus).toBe(2);
    expect(interlude.combat.hand).toEqual([]); expect(interlude.rewardIds).toEqual([]); stale.card(view.reward!.offer.choices[0]); expect(saved()).toEqual(interlude);
    resumed.game.dispose(); const next = presentation(); current = next.game; await start(next.game);
    expect(saved()).toEqual(interlude); expect(view.next).not.toBeNull(); const proceed = view.next!; view.overlay = false; proceed(); await flush();
    expect(saved().stage).toBe("combat"); expect(saved().turnsPlayed).toBe(reward.turnsPlayed + 1); expect(engine().hand).toHaveLength(4);
  }, 30_000);
  it("commits a chosen card once and rejects an unaffordable trade without spending teeth", async () => {
    const { game } = presentation(); current = game; await start(game); await firstVictory(game);
    const reward = saved(), offer = view.reward!, before = reward.runDeck.length;
    offer.actions.trade(2); expect(saved()).toEqual(reward);
    const picked = offer.offer.choices[0]; view.overlay = false; offer.actions.card(picked); offer.actions.card(picked); await flush();
    expect(saved().runDeck).toHaveLength(before + 1); expect(saved().runDeck.at(-1)?.defId).toBe(picked.id); expect(saved().depthIndex).toBe(1);
  }, 30_000);
  it("exchanges a genuinely earned two-tooth pelt immediately, without charging or granting the reward twice", async () => {
    const { game } = presentation(); current = game; await start(game);
    for (let depth = 0; depth < 6; depth++) {
      await firstVictory(game);
      if (saved().teeth >= 2) break;
      const reward = view.reward!; view.reward = null; view.overlay = false; reward.actions.upgrade(0, "attack"); await flush();
      const next = view.next!; view.next = null; view.overlay = false; next(); await flush();
    }
    const before = saved(), reward = view.reward!; expect(before.teeth).toBeGreaterThanOrEqual(2);
    const id = reward.offer.market[0].id; view.overlay = false; reward.actions.trade(0); reward.actions.trade(0); await flush();
    const after = saved(); expect(after.stage).toBe("interlude"); expect(after.teeth).toBe(before.teeth - 2);
    expect(after.runDeck).toHaveLength(before.runDeck.length + 1); expect(after.runDeck.at(-1)?.defId).toBe(id);
    expect(after.depthIndex).toBe(before.depthIndex + 1); expect(after.kills).toBe(before.kills);
  }, 30_000);
  it("can finish all eight real encounters with legal deployments and permanent campfires, then restore and replay the ending", async () => {
    const { game, table } = presentation(); current = game; await start(game);
    let turns = 1;
    for (let step = 0; step < 160 && !view.outcome; step++) {
      if (view.reward) {
        const reward = view.reward; view.reward = null; view.overlay = false;
        reward.actions.upgrade([0, 3, 4][saved().depthIndex % 3], "attack");
        await flush();
      } else if (view.next) { const next = view.next; view.next = null; view.overlay = false; next(); turns++; await flush(); }
      else for (const action of planTurn(saved())) {
        if (process.env.LACURADA_TEST_TRACE) console.log(JSON.stringify({ depth: saved().depthIndex, turn: engine().turn, scale: engine().scale, hand: engine().hand.map(c => `${c.uid}:${c.defId}`), own: engine().playerBoard.map(c => c?.defId), action }));
        const before = engine().turn; await execute(game, action); if (action.type === "bell") turns += engine().turn - before;
      }
    }
    expect(view.outcome?.won, JSON.stringify(saved(), null, 2)).toBe(true);
    expect(table.spawnEnemy.mock.calls.map(([enemy]) => enemy.id)).toEqual(ENCOUNTERS.map(enemy => enemy.id)); expect(view.chapters).toHaveLength(7);
    expect(view.outcome!.stats).toContain("Глубин пройдено: 8 из 8"); expect(view.outcome!.stats).toContain(`Ходов сыграно: ${turns}`);
    expect(saved().kills).toBe(8); expect(saved().stage).toBe("won");
    const ending = saved(), stats = view.outcome!.stats; game.dispose(); const resumed = presentation(); current = resumed.game; await start(resumed.game);
    expect(saved()).toEqual(ending); expect(view.outcome?.stats).toEqual(stats);
    view.overlay = false; view.outcome!.restart(4242); await flush(); expect(saved().stage).toBe("combat"); expect(saved().kills).toBe(0); expect(saved().runDeck).toEqual(STARTER_DECK); expect(engine().hand).toHaveLength(4);
  }, 90_000);
  it("really loses on the scale, restores the defeat, and starts a clean same-seed run", async () => {
    const { game } = presentation(); current = game; await start(game); const opening = saved();
    for (let turn = 0; turn < 20 && !view.outcome; turn++) { if (engine().drawPending) { callbacks().onDraw("side"); await flush(); } callbacks().onEndTurn(); await flush(); }
    expect(view.outcome?.won).toBe(false); expect(saved().stage).toBe("lost"); expect(saved().combat.scale).toBeLessThanOrEqual(-5);
    const defeat = saved(); game.dispose(); const resumed = presentation(); current = resumed.game; await start(resumed.game); expect(saved()).toEqual(defeat);
    view.overlay = false; view.outcome!.restart(opening.seed); await flush(); expect(saved()).toEqual(opening);
  });
  it("re-seeds reproducibly and remains playable when persistence is denied", async () => {
    const { game } = presentation(); current = game; await start(game); const opening = saved();
    await execute(game, { type: "play", uid: engine().hand[3].uid, lane: 0, sacrifices: [] });
    callbacks().onRestart(); view.restart!(opening.seed); await flush(); expect(saved()).toEqual(opening);
    callbacks().onRestart(); view.restart!(0); await flush(); expect(saved().seed).toBe(0); expect(saved().rngState).not.toBe(opening.rngState);
    vi.stubGlobal("localStorage", { getItem() { throw new Error("denied"); }, setItem() { throw new Error("quota"); } });
    const ember = engine().hand[3]; game.onCardClicked(ember.uid); game.onPlace(2); await flush(); expect(engine().playerBoard[2]?.uid).toBe(ember.uid); expect(view.saved).toBe(false); expect(view.seed).toBe(0);
  });
});
