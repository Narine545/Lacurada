/** LACURADA / four-lane rules. Data only: no browser or renderer dependencies. */
export type Rarity = "common" | "uncommon" | "rare" | "token";
export type CostType = "blood" | "bones" | "free";
export type SigilId =
  | "airborne" | "mightyLeap" | "touchOfDeath" | "sharpQuills"
  | "boneKing" | "worthySacrifice" | "manyLives" | "unkillable"
  | "bifurcated" | "trifurcated" | "leader" | "stinky" | "waterborne"
  | "boneDigger" | "sprinter" | "brittle" | "burrower" | "guardian"
  | "repulsive" | "scavenger" | "madeOfStone";

export interface CardDef {
  id: string;
  name: string;
  rarity: Rarity;
  costType: CostType;
  cost: number;
  attack: number;
  health: number;
  sigils: readonly SigilId[];
  text: string;
  flavor: string;
  heroic: boolean;
  /** Tokens reuse a project plate; imported catalogue entries always use their own art. */
  artId?: string;
  sacrificable: boolean;
  /** Canonical stat line used as an authored baseline, not a derived cost formula. */
  reference: string;
}
export interface DeckEntry { defId: string; attackBonus: number; healthBonus: number }
export type CardOrigin = "main" | "side" | "enemy" | "generated";
export interface CardInstance extends DeckEntry {
  uid: number;
  origin: CardOrigin;
  /** Only original main-deck leaves have an index. Copies are generated leaves. */
  deckIndex: number | null;
}
export interface BoardUnit extends CardInstance {
  health: number;
  direction: -1 | 1;
}
export type Lanes = [BoardUnit | null, BoardUnit | null, BoardUnit | null, BoardUnit | null];
export type Side = "player" | "enemy";
export type CombatPhase = "player" | "enemy" | "won" | "lost";
export type DrawPile = "main" | "side";

export type EnemyArchetype = "dubious" | "witch" | "goblin" | "stench" | "ghostMother" | "paladin" | "hemlet" | "kingOfBile";
export interface EnemyDef {
  id: string; name: string; title: string; archetype: EnemyArchetype;
  accent: string; intro: string; flavor: string; elite?: boolean; boss?: boolean;
  /** The opponent pays no summon costs, but exposes every arrival one turn early. */
  deck: readonly string[];
  opening: readonly { lane: number; defId: string }[];
  /** Two queued arrivals on even turns for late encounters; one otherwise. */
  doubleQueue?: boolean;
}

export interface BoardFrame {
  playerBoard: Lanes;
  enemyBoard: Lanes;
  queue: Lanes;
  bones: number;
  scale: number;
}
export type GameEventType = "draw" | "summon" | "sacrifice" | "death" | "strike" | "scale" | "move" | "queue" | "bones" | "return" | "starvation" | "turnStart" | "won" | "lost";
export interface GameEvent {
  type: GameEventType;
  side?: Side;
  lane?: number;
  targetLane?: number;
  uid?: number;
  defId?: string;
  amount?: number;
  direct?: boolean;
  message: string;
  /** A small presentation frame, never persisted. Rules commit before animation. */
  frame: BoardFrame;
}
export interface ActionResult { ok: boolean; reason?: string; events: GameEvent[] }
export interface PlayPlan { lane: number; sacrifices: number[] }

export interface SeededRandom { (): number; readonly state: number }
export function mulberry32(seed: number): SeededRandom {
  let a = seed >>> 0;
  const random = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.defineProperty(random, "state", { get: () => a >>> 0 }) as SeededRandom;
}
export function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const emptyLanes = (): Lanes => [null, null, null, null];
