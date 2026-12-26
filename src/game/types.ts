/* ------------------------------------------------------------------ */
/*  LACURADA — core domain types                                       */
/* ------------------------------------------------------------------ */

export type CardType = "attack" | "skill" | "power";
export type Rarity = "common" | "uncommon" | "rare" | "curse";
export type TargetKind = "enemy" | "self";

export type CardIcon =
  | "sword" | "mace" | "shield" | "candle" | "flame" | "eye" | "sun"
  | "hands" | "serpent" | "skull" | "bell" | "mirror" | "crown" | "book"
  | "tongue" | "bone" | "reed" | "claw" | "door" | "star" | "hook";

export interface CardDef {
  id: string;
  name: string;
  type: CardType;
  rarity: Rarity;
  cost: number;
  /** one-line rules text shown in HUD */
  text: string;
  /** Vermis-flavoured whisper under the rules text */
  flavor?: string;
  icon: CardIcon;
  /** accent colour used by procedural card art */
  accent: string;
  target: TargetKind;

  damage?: number;
  hits?: number;
  /** extra damage when the enemy is already rotting */
  bonusIfRot?: number;
  /** extra damage per distinct debuff on the enemy */
  perDebuffDamage?: number;
  /** healing granted when this card hits */
  healOnHit?: number;
  /** draw a card if this attack kills */
  killDraw?: boolean;

  block?: number;
  draw?: number;
  energy?: number;
  heal?: number;
  selfDamage?: number;

  vulnerable?: number;
  weak?: number;
  rot?: number;
  strength?: number;

  /** permanent powers */
  flameGuard?: number;
  drawBonus?: number;
  emberBonus?: number;

  exhaust?: boolean;
}

export interface CardInstance {
  uid: number;
  defId: string;
}

export interface StatusState {
  vulnerable: number;
  weak: number;
  rot: number;
  strength: number;
}

export interface PlayerState {
  hp: number;
  maxHp: number;
  block: number;
  energy: number;
  maxEnergy: number;
  status: StatusState;
  flameGuard: number;
  drawBonus: number;
  emberBonus: number;
}

export type IntentIcon = "sword" | "shield" | "skull" | "buff" | "curse" | "star";

export interface EnemyMove {
  id: string;
  name: string;
  icon: IntentIcon;
  weight: number;
  damage?: number;
  hits?: number;
  block?: number;
  strength?: number;
  weak?: number;
  vulnerable?: number;
  rot?: number;
  heal?: number;
  /** boss phase gate (1..3); undefined = every phase */
  phase?: number;
  /** narrative line the game-master whispers when the move is used */
  line?: string;
}

export type EnemyArchetype =
  | "dubious" | "witch" | "goblin" | "stench"
  | "ghostMother" | "paladin" | "hemlet" | "kingOfBile";

export interface EnemyDef {
  id: string;
  name: string;
  title: string;
  hp: number;
  archetype: EnemyArchetype;
  accent: string;
  intro: string;
  flavor: string;
  elite?: boolean;
  boss?: boolean;
  scale?: number;
  moves: EnemyMove[];
}

export interface EnemyState {
  defId: string;
  hp: number;
  maxHp: number;
  block: number;
  status: StatusState;
  /** the move telegraphed to the player right now */
  intent: EnemyMove;
  lastMoveId: string | null;
  phase: number;
}

export type CombatPhase = "player" | "enemy" | "won" | "lost";

export type GameEventType =
  | "turnStart" | "draw" | "discardHand" | "cardPlayed"
  | "damageEnemy" | "damagePlayer" | "blockPlayer" | "blockEnemy"
  | "healPlayer" | "healEnemy" | "selfDamage"
  | "rotTickEnemy" | "rotTickPlayer"
  | "statusEnemy" | "statusPlayer" | "powerGained"
  | "enemyMove" | "enemyDied" | "playerDied" | "reshuffle";

export interface GameEvent {
  type: GameEventType;
  amount?: number;
  blocked?: number;
  uid?: number;
  defId?: string;
  message?: string;
  status?: "vulnerable" | "weak" | "rot" | "strength";
}

/* ------------------------------------------------------------------ */
/*  Seeded RNG (mulberry32) — deterministic runs / tests               */
/* ------------------------------------------------------------------ */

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

export function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
