import { ALL_CARDS, CARDS } from "./cards";
import type { CombatSnapshot } from "./combatEngine";
import type { BoardUnit, CardInstance, DeckEntry, Lanes } from "./types";

export const isRecord = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);
export const boundedInteger = (v: unknown, min: number, max: number): v is number => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
const catalogueId = (v: unknown): v is string => typeof v === "string" && Object.hasOwn(CARDS, v);
export const collectibleIds = (v: unknown, limit = 128): v is string[] => Array.isArray(v) && v.length <= limit && v.every(catalogueId);
const entry = (v: unknown): v is DeckEntry => isRecord(v) && catalogueId(v.defId) && boundedInteger(v.attackBonus, 0, 16) && boundedInteger(v.healthBonus, 0, 32);

function instance(v: unknown, deckLimit: number): v is CardInstance {
  if (!isRecord(v) || typeof v.defId !== "string" || !Object.hasOwn(ALL_CARDS, v.defId) || !boundedInteger(v.uid, 1, 10_000_000) || !boundedInteger(v.attackBonus, 0, 100_000) || !boundedInteger(v.healthBonus, 0, 100_000)) return false;
  if (!["main", "side", "enemy", "generated"].includes(v.origin)) return false;
  if (v.origin === "main" ? !boundedInteger(v.deckIndex, 0, deckLimit - 1) : v.deckIndex !== null) return false;
  if (v.origin === "side" && (v.defId !== "ember" || v.attackBonus || v.healthBonus)) return false;
  if (v.origin === "generated" && !ALL_CARDS[v.defId].sigils.includes("unkillable")) return false;
  if (v.defId === "starvation" && v.origin !== "enemy") return false;
  if (v.defId === "ember" && v.origin !== "side") return false;
  return true;
}
const pickEntry = (v: DeckEntry): DeckEntry => ({ defId: v.defId, attackBonus: v.attackBonus, healthBonus: v.healthBonus });
const pickCard = (v: CardInstance): CardInstance => ({ ...pickEntry(v), uid: v.uid, origin: v.origin, deckIndex: v.deckIndex });
const pickLanes = (v: Lanes): Lanes => v.map(u => u ? { ...pickCard(u), health: u.health, direction: u.direction } as BoardUnit : null) as Lanes;

/** Shared rules validation, independent of either campaign's envelope.
 * A visit may own/deal all 201 cards; the archived descent keeps its original
 * 128-card boundary. Hydration never constructs or shuffles a combat engine. */
export function parseBattle(
  raw: unknown,
  rawDeck: unknown,
  enemyId: string,
  phase: "before" | "player" | "won" | "lost",
  deckLimit = 128,
): { deck: DeckEntry[]; combat: CombatSnapshot } | null {
  if (!Array.isArray(rawDeck) || rawDeck.length < 1 || rawDeck.length > deckLimit || !rawDeck.every(entry)) return null;
  const c = raw;
  if (!isRecord(c) || c.enemyId !== enemyId || !boundedInteger(c.turn, 1, 100_000) || !boundedInteger(c.nextUid, 1, 10_000_001)) return null;
  if (!boundedInteger(c.bones, 0, 100_000) || !boundedInteger(c.scale, -1_000_000, 1_000_000) || !boundedInteger(c.sideRemaining, 0, 10) || !boundedInteger(c.famine, 0, 100_000) || !boundedInteger(c.overkillTeeth, 0, 100_000)) return null;
  if (typeof c.started !== "boolean" || typeof c.drawPending !== "boolean" || !["player", "won", "lost"].includes(c.phase)) return null;
  const cards = (v: unknown): v is CardInstance[] => Array.isArray(v) && v.length <= 4096 && v.every(n => instance(n, deckLimit));
  const units = (v: unknown): v is Lanes => Array.isArray(v) && v.length === 4 && v.every(value => {
    if (value === null) return true;
    if (!instance(value, deckLimit)) return false;
    const unit = value as BoardUnit;
    return boundedInteger(unit.health, 1, ALL_CARDS[unit.defId].health + unit.healthBonus) && [1, -1].includes(unit.direction);
  });
  if (![c.playerBoard, c.enemyBoard, c.queue].every(units) || ![c.hand, c.drawPile, c.graveyard].every(cards) || !collectibleIds(c.enemyDeck)) return null;
  const all: CardInstance[] = [...c.hand, ...c.drawPile, ...c.graveyard, ...c.playerBoard.filter(Boolean), ...c.enemyBoard.filter(Boolean), ...c.queue.filter(Boolean)];
  if (all.length > 4096 || new Set(all.map(u => u.uid)).size !== all.length || all.some(u => u.uid >= c.nextUid)) return null;
  if (c.drawPile.some((u: CardInstance) => u.origin !== "main") || c.hand.some((u: CardInstance) => u.origin === "enemy")) return null;
  if (c.playerBoard.some((u: BoardUnit | null) => u?.origin === "enemy") || [...c.enemyBoard, ...c.queue].some(u => u && u.origin !== "enemy")) return null;
  const main = all.filter(u => u.origin === "main");
  if (main.length !== rawDeck.length || new Set(main.map(u => u.deckIndex)).size !== rawDeck.length) return null;
  if (main.some(u => { const expected = rawDeck[u.deckIndex!]; return !expected || u.defId !== expected.defId || u.attackBonus !== expected.attackBonus || u.healthBonus !== expected.healthBonus; })) return null;
  if (all.filter(u => u.origin === "side").length !== 10 - c.sideRemaining) return null;
  if (c.drawPending && (!c.started || !c.drawPile.length && !c.sideRemaining || c.phase !== "player")) return null;
  if (phase === "won") {
    if (c.phase !== "won" || c.scale < 5 || c.overkillTeeth !== c.scale - 5 || !c.started) return null;
  } else {
    if (c.overkillTeeth !== 0) return null;
    if (phase === "lost" ? c.phase !== "lost" || c.scale > -5 || !c.started : c.phase !== "player" || Math.abs(c.scale) >= 5) return null;
  }
  if (phase === "before") {
    if (c.started || c.drawPending || c.turn !== 1 || c.hand.length || c.graveyard.length || c.bones || c.scale || c.sideRemaining !== 10 || c.famine || c.playerBoard.some(Boolean) || c.enemyBoard.some(Boolean)) return null;
  } else if (!c.started) return null;
  return structuredClone({ deck: rawDeck.map(pickEntry), combat: {
    enemyId: c.enemyId, playerBoard: pickLanes(c.playerBoard), enemyBoard: pickLanes(c.enemyBoard), queue: pickLanes(c.queue),
    hand: c.hand.map(pickCard), drawPile: c.drawPile.map(pickCard), graveyard: c.graveyard.map(pickCard), enemyDeck: [...c.enemyDeck],
    bones: c.bones, scale: c.scale, sideRemaining: c.sideRemaining, phase: c.phase, turn: c.turn, started: c.started,
    drawPending: c.drawPending, famine: c.famine, nextUid: c.nextUid, overkillTeeth: c.overkillTeeth,
  } }) as { deck: DeckEntry[]; combat: CombatSnapshot };
}
