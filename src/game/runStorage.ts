import { ALL_CARDS, CARDS } from "./cards";
import { ENCOUNTERS } from "./enemies";
import type { CombatSnapshot } from "./combatEngine";
import type { BoardUnit, CardInstance, DeckEntry, Lanes } from "./types";

// The location remains stable. The envelope/rules version changes explicitly;
// a former energy/HP run is archived once, NEVER hydrated as lane combat.
export const RUN_SAVE_KEY = "lacurada.descent.v1";
export const LEGACY_SAVE_KEY = "lacurada.descent.legacy.v1";
export const RUN_FORMAT = { version: 2, rules: "four-lanes-1" } as const;
export type RunStage = "combat" | "interlude" | "reward" | "won" | "lost";
export interface RunSnapshot {
  version: 2;
  rules: typeof RUN_FORMAT.rules;
  seed: number;
  rngState: number;
  stage: RunStage;
  depthIndex: number;
  runDeck: DeckEntry[];
  teeth: number;
  kills: number;
  turnsPlayed: number;
  rewardIds: string[];
  marketIds: string[];
  combat: CombatSnapshot;
}
export interface RunStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }
export type RunReadResult = { run: RunSnapshot | null; issue?: "legacy" | "invalid" | "unavailable" };
const record = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);
const integer = (v: unknown, min: number, max: number): v is number => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
const id = (v: unknown): v is string => typeof v === "string" && Object.hasOwn(ALL_CARDS, v);
const catalogueId = (v: unknown): v is string => typeof v === "string" && Object.hasOwn(CARDS, v);
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 128 && v.every(catalogueId);
const entry = (v: unknown): v is DeckEntry => record(v) && catalogueId(v.defId) && integer(v.attackBonus, 0, 16) && integer(v.healthBonus, 0, 32);
function instance(v: unknown): v is CardInstance {
  if (!record(v) || !id(v.defId) || !integer(v.uid, 1, 10_000_000) || !integer(v.attackBonus, 0, 100_000) || !integer(v.healthBonus, 0, 100_000)) return false;
  if (!["main", "side", "enemy", "generated"].includes(v.origin)) return false;
  if (v.origin === "main" ? !integer(v.deckIndex, 0, 127) : v.deckIndex !== null) return false;
  if (v.origin === "side" && (v.defId !== "ember" || v.attackBonus || v.healthBonus)) return false;
  if (v.origin === "generated" && !ALL_CARDS[v.defId].sigils.includes("unkillable")) return false;
  if ((v.defId === "starvation") !== (v.origin === "enemy" && v.defId === "starvation")) return false;
  if (v.defId === "ember" && v.origin !== "side") return false;
  return true;
}
const units = (v: unknown): v is Lanes => Array.isArray(v) && v.length === 4 && v.every((value: unknown) => {
  if (value === null) return true;
  if (!instance(value)) return false;
  const u = value as BoardUnit;
  return integer(u.health, 1, ALL_CARDS[u.defId].health + u.healthBonus) && [1, -1].includes(u.direction);
});
const cards = (v: unknown): v is CardInstance[] => Array.isArray(v) && v.length <= 4096 && v.every(instance);
const pickEntry = (v: DeckEntry): DeckEntry => ({ defId: v.defId, attackBonus: v.attackBonus, healthBonus: v.healthBonus });
const pickCard = (v: CardInstance): CardInstance => ({ ...pickEntry(v), uid: v.uid, origin: v.origin, deckIndex: v.deckIndex });
const pickLanes = (v: Lanes): Lanes => v.map(u => u ? { ...pickCard(u), health: u.health, direction: u.direction } as BoardUnit : null) as Lanes;

/** Untrusted local data is validated as a whole, including card conservation,
 * resource ranges, stable phases, upgrades, queue shape and UID allocation. */
export function parseRun(v: unknown): RunSnapshot | null {
  if (!record(v) || v.version !== RUN_FORMAT.version || v.rules !== RUN_FORMAT.rules || !integer(v.seed, 0, 0xffffffff) || !integer(v.rngState, 0, 0xffffffff)) return null;
  if (!["combat", "interlude", "reward", "won", "lost"].includes(v.stage) || !integer(v.depthIndex, 0, 7)) return null;
  if (!Array.isArray(v.runDeck) || v.runDeck.length < 1 || v.runDeck.length > 128 || !v.runDeck.every(entry) || !ids(v.rewardIds) || !ids(v.marketIds)) return null;
  if (!integer(v.teeth, 0, 100_000) || !integer(v.kills, 0, 8) || !integer(v.turnsPlayed, 0, 100_000)) return null;
  const c = v.combat;
  if (!record(c) || c.enemyId !== ENCOUNTERS[v.depthIndex].id || !integer(c.turn, 1, 100_000) || !integer(c.nextUid, 1, 10_000_001)) return null;
  if (!integer(c.bones, 0, 100_000) || !integer(c.scale, -1_000_000, 1_000_000) || !integer(c.sideRemaining, 0, 10) || !integer(c.famine, 0, 100_000) || !integer(c.overkillTeeth, 0, 100_000)) return null;
  if (typeof c.started !== "boolean" || typeof c.drawPending !== "boolean" || !["player", "won", "lost"].includes(c.phase)) return null;
  if (![c.playerBoard, c.enemyBoard, c.queue].every(units) || ![c.hand, c.drawPile, c.graveyard].every(cards) || !ids(c.enemyDeck)) return null;
  const all: CardInstance[] = [...c.hand, ...c.drawPile, ...c.graveyard, ...c.playerBoard.filter(Boolean), ...c.enemyBoard.filter(Boolean), ...c.queue.filter(Boolean)];
  if (all.length > 4096 || new Set(all.map(u => u.uid)).size !== all.length || all.some(u => u.uid >= c.nextUid)) return null;
  if (c.drawPile.some((u: CardInstance) => u.origin !== "main") || c.hand.some((u: CardInstance) => u.origin === "enemy")) return null;
  if (c.playerBoard.some((u: BoardUnit | null) => u?.origin === "enemy") || [...c.enemyBoard, ...c.queue].some(u => u && u.origin !== "enemy")) return null;
  const main = all.filter(u => u.origin === "main");
  if (main.length !== v.runDeck.length || new Set(main.map(u => u.deckIndex)).size !== v.runDeck.length) return null;
  if (main.some(u => { const expected = v.runDeck[u.deckIndex!]; return !expected || u.defId !== expected.defId || u.attackBonus !== expected.attackBonus || u.healthBonus !== expected.healthBonus; })) return null;
  if (all.filter(u => u.origin === "side").length !== 10 - c.sideRemaining) return null;
  if (c.drawPending && (!c.started || !c.drawPile.length && !c.sideRemaining || c.phase !== "player")) return null;
  const victory = v.stage === "reward" || v.stage === "won";
  if (victory) {
    if (c.phase !== "won" || c.scale < 5 || c.overkillTeeth !== c.scale - 5 || v.kills !== v.depthIndex + 1 || !c.started) return null;
    if (v.stage === "won" ? v.depthIndex !== 7 : v.depthIndex === 7) return null;
  } else {
    if (v.kills !== v.depthIndex || c.overkillTeeth !== 0) return null;
    if (v.stage === "lost" ? c.phase !== "lost" || c.scale > -5 || !c.started : c.phase !== "player" || Math.abs(c.scale) >= 5) return null;
  }
  if (v.stage === "interlude") {
    if (c.started || c.drawPending || c.turn !== 1 || c.hand.length || c.graveyard.length || c.bones || c.scale || c.sideRemaining !== 10 || c.famine || c.playerBoard.some(Boolean) || c.enemyBoard.some(Boolean)) return null;
  } else if (!c.started) return null;
  if (v.stage === "reward") {
    if (v.rewardIds.length !== 3 || new Set(v.rewardIds).size !== 3 || v.marketIds.length !== 3) return null;
    if (v.marketIds.some((id: string, i: number) => CARDS[id].rarity !== ["common", "uncommon", "rare"][i])) return null;
  } else if (v.rewardIds.length || v.marketIds.length) return null;
  return structuredClone({ ...RUN_FORMAT, seed: v.seed, rngState: v.rngState, stage: v.stage, depthIndex: v.depthIndex,
    runDeck: v.runDeck.map(pickEntry), teeth: v.teeth, kills: v.kills, turnsPlayed: v.turnsPlayed, rewardIds: [...v.rewardIds], marketIds: [...v.marketIds],
    combat: { enemyId: c.enemyId, playerBoard: pickLanes(c.playerBoard), enemyBoard: pickLanes(c.enemyBoard), queue: pickLanes(c.queue),
      hand: c.hand.map(pickCard), drawPile: c.drawPile.map(pickCard), graveyard: c.graveyard.map(pickCard), enemyDeck: [...c.enemyDeck],
      bones: c.bones, scale: c.scale, sideRemaining: c.sideRemaining, phase: c.phase, turn: c.turn, started: c.started,
      drawPending: c.drawPending, famine: c.famine, nextUid: c.nextUid, overkillTeeth: c.overkillTeeth } }) as RunSnapshot;
}
export function readRun(storage?: RunStorage): RunReadResult {
  try {
    const store = storage ?? localStorage, raw = store.getItem(RUN_SAVE_KEY);
    if (raw === null) return { run: null };
    if (raw.length > 1_000_000) return { run: null, issue: "invalid" };
    const value: unknown = JSON.parse(raw);
    if (record(value) && value.version === 1) {
      if (!store.getItem(LEGACY_SAVE_KEY)) store.setItem(LEGACY_SAVE_KEY, raw);
      return { run: null, issue: "legacy" };
    }
    const run = parseRun(value);
    return run ? { run } : { run: null, issue: "invalid" };
  } catch (error) { return { run: null, issue: error instanceof SyntaxError ? "invalid" : "unavailable" }; }
}
/** Persist ONCE per fully resolved action, before the first presentation await. */
export function writeRun(run: RunSnapshot, storage?: RunStorage): boolean {
  try { (storage ?? localStorage).setItem(RUN_SAVE_KEY, JSON.stringify(run)); return true; }
  catch { return false; }
}
export const newRunSeed = (previous?: number): number => {
  const seed = Date.now() >>> 0; return seed === previous ? (seed + 1) >>> 0 : seed;
};
