import { CARDS } from "./cards";
import { ENCOUNTERS } from "./enemies";
import type { CombatSnapshot } from "./combatEngine";
import type { DeckEntry } from "./types";
import { isRecord as record, boundedInteger as integer, collectibleIds as ids, parseBattle } from "./combatStorage";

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
/** Untrusted local data is validated as a whole, including card conservation,
 * resource ranges, stable phases, upgrades, queue shape and UID allocation. */
export function parseRun(v: unknown): RunSnapshot | null {
  if (!record(v) || v.version !== RUN_FORMAT.version || v.rules !== RUN_FORMAT.rules || !integer(v.seed, 0, 0xffffffff) || !integer(v.rngState, 0, 0xffffffff)) return null;
  if (!["combat", "interlude", "reward", "won", "lost"].includes(v.stage) || !integer(v.depthIndex, 0, 7)) return null;
  if (!ids(v.rewardIds) || !ids(v.marketIds)) return null;
  if (!integer(v.teeth, 0, 100_000) || !integer(v.kills, 0, 8) || !integer(v.turnsPlayed, 0, 100_000)) return null;
  const victory = v.stage === "reward" || v.stage === "won";
  if (v.kills !== v.depthIndex + (victory ? 1 : 0)) return null;
  if (victory && (v.stage === "won" ? v.depthIndex !== 7 : v.depthIndex === 7)) return null;
  const phase = victory ? "won" : v.stage === "lost" ? "lost" : v.stage === "interlude" ? "before" : "player";
  const validated = parseBattle(v.combat, v.runDeck, ENCOUNTERS[v.depthIndex].id, phase);
  if (!validated) return null;
  if (v.stage === "reward") {
    if (v.rewardIds.length !== 3 || new Set(v.rewardIds).size !== 3 || v.marketIds.length !== 3) return null;
    if (v.marketIds.some((id: string, i: number) => CARDS[id].rarity !== ["common", "uncommon", "rare"][i])) return null;
  } else if (v.rewardIds.length || v.marketIds.length) return null;
  return structuredClone({ ...RUN_FORMAT, seed: v.seed, rngState: v.rngState, stage: v.stage, depthIndex: v.depthIndex,
    runDeck: validated.deck, teeth: v.teeth, kills: v.kills, turnsPlayed: v.turnsPlayed, rewardIds: [...v.rewardIds], marketIds: [...v.marketIds],
    combat: validated.combat }) as RunSnapshot;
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
