import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HudCallbacks } from "../ui/Hud";
import type { TableScene } from "../scene/TableScene";
import type { DungeonSynth } from "../audio/DungeonSynth";
import type { CombatEngine } from "./combatEngine";
import type { CardDef, EnemyDef } from "./types";
import type { DepthInfo } from "./enemies";
import { cardDef } from "./cards";
import { ENCOUNTERS } from "./enemies";
import { LacuradaGame } from "./LacuradaGame";
import { RUN_SAVE_KEY, readRun } from "./runStorage";

type Reward = { choices: CardDef[]; onCard: (card: CardDef) => void; onHeal: () => void; onMaxHp: () => void };
type Outcome = { won: boolean; stats: string[]; restart: (seed?: number) => void };

// Only the presentation is replaced. The director, rules, decks, rewards and
// encounter progression below are the same classes and data as the live game.
const view = vi.hoisted(() => ({
  callbacks: null as HudCallbacks | null,
  engine: null as CombatEngine | null,
  overlay: false,
  reward: null as Reward | null,
  next: null as (() => void) | null,
  outcome: null as Outcome | null,
  chapters: [] as string[],
  pile: [] as string[],
  syncCount: 0,
  motionWait: null as Promise<void> | null,
  restart: null as ((seed: number) => void) | null,
  seed: 0, saved: false,
}));

vi.mock("../ui/Hud", () => ({
  intentLabel: () => "intent",
  Hud: class {
    constructor(callbacks: HudCallbacks) { view.callbacks = callbacks; }
    get hasOverlay() { return view.overlay; }
    sync(engine: CombatEngine) { view.engine = engine; view.syncCount++; }
    showReward(choices: CardDef[], _heal: number, _max: number, onCard: Reward["onCard"], onHeal: () => void, onMaxHp: () => void) {
      view.overlay = true; view.reward = { choices, onCard, onHeal, onMaxHp };
    }
    showInterlude(depth: DepthInfo, _enemy: EnemyDef, next: () => void) {
      view.overlay = true; view.chapters.push(depth.place); view.next = next;
    }
    showGameOver(won: boolean, _sub: string, stats: string[], restart: (seed?: number) => void) {
      view.overlay = true; view.outcome = { won, stats, restart };
    }
    showDeck(ids: string[]) { view.pile = ids; }
    hideOverlays() { view.overlay = false; }
    setPileSource() {} clearHandInstant() {} freezeHand() {}
    setRunInfo(seed: number, saved: boolean) { view.seed = seed; view.saved = saved; }
    confirmRestart(_seed: number, restart: (seed: number) => void) { view.restart = restart; }
    whenHandSettled() { return Promise.resolve(); }
    playCardAnim() { return view.motionWait ?? Promise.resolve(); }
    discardHandAnim() { return view.motionWait ?? Promise.resolve(); }
    setMusicMuted() {} clearLog() {} log() {} hideTooltip() {} setHint() {}
    banner() {} floatText() {} hurtFlash() {} dispose() {}
  },
}));

function presentation() {
  const canvas = { style: { cursor: "default" } };
  const table = {
    engine: { getRenderingCanvas: () => canvas },
    setDepth: vi.fn(), setTargeting: vi.fn(), setEnemyHover: vi.fn(), pulsePile: vi.fn(), hideDefeatedEnemy: vi.fn(),
    spawnEnemy: vi.fn(async (_enemy: EnemyDef) => {}), setIntent: vi.fn(), setPiles: vi.fn(),
    projectEnemy: () => ({ x: 0, y: 0 }), projectPlayer: () => ({ x: 0, y: 0 }),
    projectPile: () => ({ x: 0, y: 0, width: 30 }),
    enemyHitAnim: vi.fn(async () => {}), enemyAttackAnim: vi.fn(async () => {}),
    enemyBlockAnim: vi.fn(async () => {}), enemyDeathAnim: vi.fn(async () => {}), playerHitAnim: vi.fn(),
  };
  const audio = {
    muted: true, intensity: 0, start: vi.fn(), setMuted(value: boolean) { this.muted = value; },
    draw() {}, select() {}, error() {}, playCard() {}, shuffleSfx() {}, blockedHit() {}, hit() {},
    playerHurt() {}, blockUp() {}, heal() {}, rotSfx() {}, reward() {}, enemyDie() {}, playerDie() {}, victory() {},
  };
  const game = new LacuradaGame(table as unknown as TableScene, audio as unknown as DungeonSynth);
  return { game, table, audio };
}

async function start(game: LacuradaGame) {
  const started = game.start();
  await vi.runAllTimersAsync();
  await started;
}

const engine = () => view.engine!;
const callbacks = () => view.callbacks!;

async function play(game: LacuradaGame, uid: number) {
  game.onCardClicked(uid);
  game.onEnemyClicked(); // Self-targeted cards already set the busy guard.
  await vi.runAllTimersAsync();
}

let current: LacuradaGame | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(4242);
  vi.stubGlobal("window", {
    setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
    addEventListener: vi.fn(),
  });
  const memory = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => memory.set(key, value) });
  vi.stubGlobal("document", { body: { classList: { remove() {}, contains: () => false } } });
  Object.assign(view, { callbacks: null, engine: null, overlay: false, reward: null, next: null, outcome: null, chapters: [], pile: [], syncCount: 0, motionWait: null, restart: null, seed: 0, saved: false });
});

afterEach(() => {
  current?.dispose(); current = undefined;
  vi.useRealTimers(); vi.unstubAllGlobals();
});

describe("run director", () => {
  it("opens muted, presents actual piles, and accepts a selected attack only once", async () => {
    const { game, audio } = presentation(); current = game;
    await start(game);
    expect(audio.start).not.toHaveBeenCalled();
    expect(engine().hand).toHaveLength(5);
    callbacks().onPile("draw"); expect(view.pile).toHaveLength(5);
    callbacks().onPile("discard"); expect(view.pile).toEqual([]);
    const uid = engine().hand[0].uid;
    game.onCardClicked(uid); game.onEnemyClicked(); game.onCardClicked(uid); game.onEnemyClicked();
    await vi.runAllTimersAsync();
    expect(engine().enemy.hp).toBe(24);
    expect(engine().player.energy).toBe(2);
    callbacks().onPile("discard"); expect(view.pile).toEqual(["rusted_blade"]);
  });

  it("can finish all eight depths, counts real turns, and restarts from the ending", async () => {
    const { game, table } = presentation(); current = game;
    await start(game);
    let expectedTurns = 1;
    const phases = new Set<number>();
    // A simple deterministic reader. No HP, damage, deck or RNG is overridden.
    for (let action = 0; action < 900 && !view.outcome; action++) {
      if (view.reward) {
        const reward = view.reward; view.reward = null; view.overlay = false;
        if (engine().player.hp < 42) reward.onHeal();
        else {
          const score = (card: CardDef) => ((card.damage ?? 0) * (card.hits ?? 1) + (card.rot ?? 0) * 4 + (card.heal ?? card.healOnHit ?? 0) * 2 + (card.block ?? 0) * .35 + (card.flameGuard ?? 0) * 6 + (card.drawBonus ?? 0) * 12 + (card.emberBonus ?? 0) * 18) / Math.max(1, card.cost);
          reward.onCard([...reward.choices].sort((a, b) => score(b) - score(a))[0]);
        }
        await vi.runAllTimersAsync();
      } else if (view.next) {
        const next = view.next; view.next = null; view.overlay = false;
        next(); expectedTurns++;
        await vi.runAllTimersAsync();
      } else {
        phases.add(engine().enemy.phase);
        const e = engine();
        const incoming = Math.max(0, ((e.enemy.intent.damage ?? 0) + e.enemy.status.strength) * (e.enemy.intent.hits ?? 1) - e.player.block);
        const priority = (card: CardDef) => card.cost === 0 ? 100 : (
          (card.damage ?? 0) * (card.hits ?? 1) + (card.rot ?? 0) * 3 +
          Math.min(card.block ?? 0, incoming) * 1.4 +
          Math.min(card.heal ?? card.healOnHit ?? 0, e.player.maxHp - e.player.hp) * 2 +
          (card.flameGuard ?? 0) * 6 + (card.emberBonus ?? 0) * 20 +
          (card.drawBonus ?? 0) * 15 + (card.energy ?? 0) * 10 +
          (e.enemy.status.weak === 0 ? card.weak ?? 0 : 0) * 3 + (card.vulnerable ?? 0) * 2
        ) / Math.max(1, card.cost);
        const card = e.hand.filter(instance => e.canPlay(instance.uid).ok)
          .sort((a, b) => priority(cardDef(b.defId)) - priority(cardDef(a.defId)))[0];
        if (card) await play(game, card.uid);
        else {
          const previousTurn = engine().turn;
          callbacks().onEndTurn();
          expectedTurns += engine().turn - previousTurn;
          await vi.runAllTimersAsync();
        }
      }
    }
    expect(view.outcome?.won, view.outcome?.stats.join("\n")).toBe(true);
    expect(table.spawnEnemy.mock.calls.map(([enemy]) => enemy.id)).toEqual(ENCOUNTERS.map(enemy => enemy.id));
    expect(view.chapters).toHaveLength(7);
    expect(phases.has(3)).toBe(true);
    expect(view.outcome!.stats).toContain("Глубин пройдено: 8 из 8");
    expect(view.outcome!.stats).toContain("Убито тварей Вермиса: 8");
    expect(view.outcome!.stats).toContain(`Ходов сыграно: ${expectedTurns}`);
    expect(readRun().run?.stage).toBe("won");
    const stats = view.outcome!.stats;
    game.dispose();
    const restored = presentation(); current = restored.game;
    await start(restored.game);
    expect(view.outcome?.stats).toEqual(stats);
    expect(readRun().run?.kills).toBe(8);
    view.overlay = false; view.outcome!.restart();
    await vi.runAllTimersAsync();
    expect(engine().enemyDef.id).toBe(ENCOUNTERS[0].id);
    expect(engine().player.hp).toBe(78);
    expect(engine().hand).toHaveLength(5);
    expect(engine().turn).toBe(1);
  });

  it("presents a defeat and resets life, deck and turn on another descent", async () => {
    const { game } = presentation(); current = game;
    await start(game);
    for (let turn = 0; turn < 100 && !view.outcome; turn++) {
      callbacks().onEndTurn(); await vi.runAllTimersAsync();
    }
    expect(view.outcome?.won).toBe(false);
    expect(view.outcome!.stats).toContain("Убито тварей: 0");
    expect(readRun().run?.stage).toBe("lost");
    game.dispose();
    const restored = presentation(); current = restored.game;
    await start(restored.game);
    expect(view.outcome?.won).toBe(false);
    view.overlay = false; view.outcome!.restart();
    await vi.runAllTimersAsync();
    expect(engine().player.hp).toBe(78);
    expect(engine().player.maxHp).toBe(78);
    expect(engine().hand.length + engine().drawPile.length).toBe(10);
    expect(engine().turn).toBe(1);
  });

  it("does not touch the disposed HUD when an in-flight play resolves", async () => {
    const { game } = presentation(); current = game;
    await start(game);
    game.onCardClicked(engine().hand[0].uid); game.onEnemyClicked();
    const syncs = view.syncCount;
    game.dispose(); current = undefined;
    await vi.runAllTimersAsync();
    expect(view.syncCount).toBe(syncs);
  });

  it("commits a play before its animation, and resumes it once after a mid-flight reload", async () => {
    const { game } = presentation(); current = game;
    await start(game);
    let finish!: () => void;
    view.motionWait = new Promise<void>(resolve => { finish = resolve; });
    const uid = engine().hand[0].uid;
    game.onCardClicked(uid); game.onEnemyClicked();
    const committed = readRun().run!;
    expect(committed.combat.enemy.hp).toBe(24);
    expect(committed.combat.player.energy).toBe(2);
    expect(committed.combat.hand.some(card => card.uid === uid)).toBe(false);
    game.dispose(); view.motionWait = null;
    const resumed = presentation(); current = resumed.game;
    await start(resumed.game);
    expect(engine().snapshot()).toEqual(committed.combat);
    finish(); await vi.runAllTimersAsync();
    expect(engine().snapshot()).toEqual(committed.combat);
    resumed.game.onCardClicked(uid); resumed.game.onEnemyClicked();
    await vi.runAllTimersAsync();
    expect(readRun().run).toEqual(committed);
  });

  it("keeps reward rolls, and commits a chosen reward before the next apparition can load", async () => {
    const { game } = presentation(); current = game;
    await start(game);
    for (let action = 0; action < 60 && !view.reward; action++) {
      const card = engine().hand.find(card => engine().canPlay(card.uid).ok);
      if (card) await play(game, card.uid);
      else { callbacks().onEndTurn(); await vi.runAllTimersAsync(); }
    }
    expect(view.reward).not.toBeNull();
    const reward = readRun().run!;
    expect(reward.stage).toBe("reward"); expect(reward.kills).toBe(1);
    game.dispose(); view.reward = null;
    const resumed = presentation(); current = resumed.game;
    await start(resumed.game);
    expect(view.reward!.choices.map(card => card.id)).toEqual(reward.rewardIds);
    expect(readRun().run).toEqual(reward);
    resumed.table.spawnEnemy.mockReturnValueOnce(new Promise<void>(() => {}));
    view.overlay = false; view.reward!.onMaxHp();
    const interlude = readRun().run!;
    expect(interlude.stage).toBe("interlude"); expect(interlude.depthIndex).toBe(1);
    expect(interlude.playerMaxHp).toBe(84); expect(interlude.kills).toBe(1);
    expect(interlude.rewardIds).toEqual([]);
    resumed.game.dispose(); view.reward = null;
    const next = presentation(); current = next.game;
    await start(next.game);
    expect(readRun().run).toEqual(interlude); expect(view.next).not.toBeNull();
    expect(engine().hand).toEqual([]);
    view.overlay = false; view.next!(); await vi.runAllTimersAsync();
    expect(readRun().run?.stage).toBe("combat");
    expect(engine().player.maxHp).toBe(84); expect(engine().hand).toHaveLength(5);
    expect(readRun().run?.turnsPlayed).toBe(reward.turnsPlayed + 1);
  });

  it("re-seeds a replay and keeps playing when persistence is denied", async () => {
    const { game } = presentation(); current = game;
    await start(game);
    const opening = readRun().run!;
    await play(game, engine().hand[0].uid);
    callbacks().onRestart(); view.restart!(opening.seed); await vi.runAllTimersAsync();
    expect(readRun().run).toEqual(opening);
    callbacks().onRestart(); view.restart!(99); await vi.runAllTimersAsync();
    expect(view.seed).toBe(99);
    expect(readRun().run?.rngState).not.toBe(opening.rngState);
    vi.stubGlobal("localStorage", { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } });
    await play(game, engine().hand[0].uid);
    expect(view.saved).toBe(false); expect(engine().enemy.hp).toBe(24);
    expect(view.seed).toBe(99);
  });

});
