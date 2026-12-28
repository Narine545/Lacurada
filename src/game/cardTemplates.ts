import type { CostType, Rarity, SigilId } from "./types";

export interface CardTemplate {
  attack: number; health: number; costType: CostType; cost: number;
  sigils: readonly SigilId[]; reference: string; rarity: Rarity; sacrificable?: boolean;
}
const blood = (attack: number, health: number, cost: number, reference: string, sigils: readonly SigilId[] = [], rarity: Rarity = "common"): CardTemplate => ({ attack, health, cost, costType: "blood", reference, sigils, rarity });
const bones = (attack: number, health: number, cost: number, reference: string, sigils: readonly SigilId[] = [], rarity: Rarity = "common"): CardTemplate => ({ attack, health, cost, costType: "bones", reference, sigils, rarity });
/** Inspectable Act I / Kaycee baselines, plus explicitly named adaptations
 * (Gravedigger/Skeleton from Act II, Sprinter Moose and paid stone).
 * No random assignment, no claim that PowerLevel uniquely determines cost. */
export const TEMPLATES = {
  stoat: blood(1, 3, 1, "Stoat (Act I)"),
  frog: blood(1, 2, 1, "Bullfrog", ["mightyLeap"]),
  wolf: blood(3, 2, 2, "Wolf"),
  raven: blood(2, 3, 2, "Raven", ["airborne"], "uncommon"),
  bat: bones(2, 1, 4, "Bat", ["airborne"]),
  bear: blood(4, 6, 3, "Grizzly", [], "uncommon"),
  adder: blood(1, 1, 2, "Adder", ["touchOfDeath"], "uncommon"),
  cat: blood(0, 1, 1, "Cat", ["manyLives"], "uncommon"),
  roach: bones(1, 1, 4, "Cockroach", ["unkillable"], "uncommon"),
  porcupine: blood(1, 2, 1, "Porcupine", ["sharpQuills"]),
  goat: blood(0, 1, 1, "Black Goat", ["worthySacrifice"], "uncommon"),
  ratKing: blood(2, 1, 2, "Rat King", ["boneKing"]),
  alpha: bones(1, 2, 4, "Alpha (Act I)", ["leader"], "uncommon"),
  skunk: blood(0, 3, 1, "Skunk", ["stinky"]),
  otter: blood(1, 1, 1, "River Otter", ["waterborne"]),
  digger: bones(0, 3, 2, "Gravedigger (Act II); adapted two-bone cost", ["boneDigger"]),
  elk: blood(2, 4, 2, "Elk", ["sprinter"]),
  skeleton: { attack: 1, health: 1, cost: 0, costType: "free", sigils: ["brittle"], reference: "Skeleton", rarity: "common" } as CardTemplate,
  mole: blood(0, 4, 1, "Mole", ["burrower"]),
  hound: blood(2, 3, 2, "Bloodhound", ["guardian"]),
  mantis: blood(1, 1, 1, "Mantis", ["bifurcated"], "uncommon"),
  mantisGod: blood(1, 1, 1, "Mantis God", ["trifurcated"], "rare"),
  raccoon: bones(1, 1, 1, "Raccoon (Kaycee)", ["scavenger"]),
  shark: blood(4, 2, 3, "Great White", ["waterborne"], "uncommon"),
  moose: blood(3, 7, 3, "Moose Buck; movement uses Sprinter", ["sprinter"], "uncommon"),
  urayuli: blood(7, 7, 4, "Urayuli", [], "rare"),
  geck: { attack: 1, health: 1, cost: 0, costType: "free", sigils: [], reference: "Geck", rarity: "rare" } as CardTemplate,
  vulture: bones(3, 3, 8, "Turkey Vulture", ["airborne"], "uncommon"),
  kingfisher: blood(1, 1, 1, "Kingfisher", ["airborne", "waterborne"]),
  moleman: blood(0, 6, 1, "Mole Man", ["burrower", "mightyLeap"], "rare"),
  stone: { ...bones(0, 5, 2, "Boulder silhouette; authored two-bone cost", ["madeOfStone"]), sacrificable: false },
} as const;
export type TemplateId = keyof typeof TEMPLATES;
