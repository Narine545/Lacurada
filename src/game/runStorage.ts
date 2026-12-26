import { CARDS } from "./cards";
import { ENCOUNTERS } from "./enemies";
import type { CombatSnapshot } from "./combatEngine";
import type { CardInstance, StatusState } from "./types";

export const RUN_SAVE_KEY = "lacurada.descent.v1";
const RULES = "cinnabar-1";
export type RunStage = "combat" | "interlude" | "reward" | "won" | "lost";
export interface RunSnapshot {
  version: 1;
  rules: typeof RULES;
  seed: number;
  rngState: number;
  stage: RunStage;
  depthIndex: number;
  runDeck: string[];
  playerHp: number;
  playerMaxHp: number;
  kills: number;
  turnsPlayed: number;
  rewardIds: string[];
  combat: CombatSnapshot;
}
export const RUN_FORMAT = { version: 1, rules: RULES } as const;
export interface RunStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }
export type RunReadResult = { run: RunSnapshot | null; issue?: "invalid" | "unavailable" };

const record = (value: unknown): value is Record<string, any> => typeof value === "object" && value !== null && !Array.isArray(value);
const integer = (value: unknown, min: number, max: number): value is number => Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
const status = (value: unknown): value is StatusState => record(value) && ["vulnerable", "weak", "rot", "strength"].every(key => integer(value[key], 0, 9999));
const cardIds = (value: unknown): value is string[] => Array.isArray(value) && value.length <= 120 && value.every(id => typeof id === "string" && Object.hasOwn(CARDS, id));
const instances = (value: unknown): value is CardInstance[] => Array.isArray(value) && value.length <= 120 && value.every(card => record(card) && integer(card.uid, 1, 1_000_000) && typeof card.defId === "string" && Object.hasOwn(CARDS, card.defId));

/** Treat local storage as untrusted, stale data. No partial hydration: a damaged
 * or incompatible print starts a fresh run instead of poisoning the engine. */
export function parseRun(value: unknown): RunSnapshot | null {
  if (!record(value) || value.version !== 1 || value.rules !== RULES || !integer(value.seed, 0, 0xffffffff) || !integer(value.rngState, 0, 0xffffffff)) return null;
  if (!["combat", "interlude", "reward", "won", "lost"].includes(value.stage) || !integer(value.depthIndex, 0, ENCOUNTERS.length - 1)) return null;
  if (!cardIds(value.runDeck) || value.runDeck.length < 1 || !cardIds(value.rewardIds)) return null;
  if (!integer(value.playerMaxHp, 1, 9999) || !integer(value.playerHp, 0, value.playerMaxHp) || !integer(value.kills, 0, 8) || !integer(value.turnsPlayed, 0, 100_000)) return null;
  const c = value.combat;
  if (!record(c) || !record(c.player) || !record(c.enemy) || !integer(c.turn, 1, 100_000)) return null;
  const p = c.player, e = c.enemy, def = ENCOUNTERS[value.depthIndex];
  if (p.maxHp !== value.playerMaxHp || !integer(p.hp, -9999, p.maxHp) || !integer(p.maxEnergy, 1, 999) || !integer(p.energy, 0, 9999) || !status(p.status)) return null;
  if (!["block", "flameGuard", "drawBonus", "emberBonus"].every(key => integer(p[key], 0, 9999))) return null;
  if (e.defId !== def.id || e.maxHp !== def.hp || !integer(e.hp, -9999, e.maxHp) || !integer(e.block, 0, 9999) || !status(e.status) || !integer(e.phase, 1, 3)) return null;
  if (!def.moves.some(move => move.id === e.intentId) || !(e.lastMoveId === null || def.moves.some(move => move.id === e.lastMoveId))) return null;
  if (![c.hand, c.drawPile, c.discardPile, c.exhaustPile].every(instances)) return null;
  const cards: CardInstance[] = [...c.hand, ...c.drawPile, ...c.discardPile, ...c.exhaustPile];
  if (cards.length !== value.runDeck.length || new Set(cards.map(card => card.uid)).size !== cards.length) return null;
  if (cards.map(card => card.defId).sort().join("|") !== [...value.runDeck].sort().join("|")) return null;
  const terminal = value.stage === "reward" || value.stage === "won";
  if (terminal) {
    if (c.phase !== "won" || e.hp > 0 || value.kills !== value.depthIndex + 1) return null;
    if (value.stage === "won" ? value.depthIndex !== 7 : value.depthIndex === 7) return null;
  } else {
    if (value.kills !== value.depthIndex) return null;
    if (value.stage === "lost" ? c.phase !== "lost" || p.hp > 0 : c.phase !== "player" || p.hp <= 0 || e.hp <= 0) return null;
  }
  if (value.stage === "interlude" && (c.hand.length !== 0 || c.turn !== 1 || c.discardPile.length !== 0 || c.exhaustPile.length !== 0)) return null;
  if (value.stage === "reward" ? value.rewardIds.length !== 3 || new Set(value.rewardIds).size !== 3 : value.rewardIds.length !== 0) return null;
  // Strip unknown properties, prototypes and references. Intents are restored
  // from the local bestiary, never from data in the save file.
  return structuredClone({ ...RUN_FORMAT, seed: value.seed, rngState: value.rngState, stage: value.stage, depthIndex: value.depthIndex,
    runDeck: value.runDeck, playerHp: value.playerHp, playerMaxHp: value.playerMaxHp, kills: value.kills, turnsPlayed: value.turnsPlayed,
    rewardIds: value.rewardIds, combat: {
      player: { hp: p.hp, maxHp: p.maxHp, block: p.block, energy: p.energy, maxEnergy: p.maxEnergy, status: pickStatus(p.status), flameGuard: p.flameGuard, drawBonus: p.drawBonus, emberBonus: p.emberBonus },
      enemy: { defId: e.defId, hp: e.hp, maxHp: e.maxHp, block: e.block, status: pickStatus(e.status), intentId: e.intentId, lastMoveId: e.lastMoveId, phase: e.phase },
      hand: pickCards(c.hand), drawPile: pickCards(c.drawPile), discardPile: pickCards(c.discardPile), exhaustPile: pickCards(c.exhaustPile), phase: c.phase, turn: c.turn,
    } }) as RunSnapshot;
}
const pickStatus = (s: StatusState): StatusState => ({ vulnerable: s.vulnerable, weak: s.weak, rot: s.rot, strength: s.strength });
const pickCards = (cards: CardInstance[]): CardInstance[] => cards.map(({ uid, defId }) => ({ uid, defId }));

export function readRun(storage?: RunStorage): RunReadResult {
  try {
    const raw = (storage ?? localStorage).getItem(RUN_SAVE_KEY);
    if (raw === null) return { run: null };
    if (raw.length > 100_000) return { run: null, issue: "invalid" };
    const run = parseRun(JSON.parse(raw));
    return run ? { run } : { run: null, issue: "invalid" };
  } catch (error) {
    return { run: null, issue: error instanceof SyntaxError ? "invalid" : "unavailable" };
  }
}

/** One synchronous write per committed action, BEFORE presentation awaits.
 * Reloading mid-animation resumes its completed rules, never pays twice. */
export function writeRun(run: RunSnapshot, storage?: RunStorage): boolean {
  try { (storage ?? localStorage).setItem(RUN_SAVE_KEY, JSON.stringify(run)); return true; }
  catch { return false; } // private mode, quota, or disabled storage: still playable
}

export const newRunSeed = (previous?: number): number => {
  const seed = Date.now() >>> 0;
  return seed === previous ? (seed + 1) >>> 0 : seed;
};
