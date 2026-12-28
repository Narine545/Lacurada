import type { CardDef } from "../game/types";
import { hashString } from "../game/types";

/** Presentation classification from visual review of the imported plates, NOT
 * upstream edition metadata (the source has none). Keep these illustrated
 * scenes matte, including Дудочница. Neither rarity nor a black-pixel threshold
 * can turn the finish on; review a new illustration before adding it below. */
export const CLASSIC_HERO_SCENES: ReadonlySet<string> = new Set([
  "hero_doll", "hero_dubious", "hero_ghostmother", "hero_goblin", "hero_hemlet", "hero_king",
  "hero_necromancer", "hero_paladin", "hero_piper", "hero_reader", "hero_stench", "hero_witch",
]);
/** Explicit finish allowlist; an unknown future hero stays matte by default. */
export const FOIL_EDITION_IDS: ReadonlySet<string> = new Set([
  "hero_alchemist", "hero_andes", "hero_angel", "hero_antiquarian", "hero_archer",
  "hero_aztec", "hero_baker", "hero_barbarian", "hero_barmaid", "hero_bazaar",
  "hero_beekeeper", "hero_beequeen", "hero_byzant", "hero_captain", "hero_cartographer",
  "hero_celt", "hero_censer", "hero_chandler", "hero_chef", "hero_climber",
  "hero_clockmaker", "hero_cooper", "hero_courtesan", "hero_crane", "hero_crowqueen",
  "hero_dancer", "hero_dealer", "hero_diver", "hero_dizzy", "hero_double",
  "hero_duchess", "hero_duelist", "hero_egypt", "hero_fence", "hero_ferryman",
  "hero_fisherwoman", "hero_flamen", "hero_flamenco", "hero_fletcher", "hero_fortune",
  "hero_gargoyle", "hero_ghostcaptain", "hero_gorgon", "hero_gravedigger", "hero_greece",
  "hero_guardian", "hero_harpy", "hero_headsman", "hero_healer", "hero_hiccup",
  "hero_highness", "hero_hornblower", "hero_housekeeper", "hero_hunchback", "hero_huntress",
  "hero_jester", "hero_keykeeper", "hero_kimonosmug", "hero_kneeling", "hero_labrys",
  "hero_lamia", "hero_lampkeeper", "hero_lamplighter", "hero_laugh", "hero_leanin",
  "hero_levitator", "hero_lifter", "hero_lilyqueen", "hero_lookout", "hero_marble",
  "hero_mason", "hero_matriarch", "hero_mender", "hero_merchant", "hero_mermaid",
  "hero_mirth", "hero_moon", "hero_moonpriest", "hero_mothmadonna", "hero_nightqueen",
  "hero_nord", "hero_odalisque", "hero_overlook", "hero_overseer", "hero_pauper",
  "hero_pearl", "hero_pearlqueen", "hero_pensive", "hero_pilot", "hero_pirate",
  "hero_plague", "hero_poet", "hero_pout", "hero_proud", "hero_reaper",
  "hero_regent", "hero_renaiss", "hero_rome", "hero_rose", "hero_rower",
  "hero_sage", "hero_savanna", "hero_scared", "hero_scholar", "hero_sealkeeper",
  "hero_seductress", "hero_sheba", "hero_shrine", "hero_siren", "hero_snakegoddess",
  "hero_sneeze", "hero_sorceress", "hero_sovereign", "hero_spark", "hero_sphinx",
  "hero_steppe", "hero_sultana", "hero_tea", "hero_tease", "hero_thrower",
  "hero_tinker", "hero_torchbearer", "hero_vampbride", "hero_vampire", "hero_vault",
  "hero_veilkeeper", "hero_victoria", "hero_violin", "hero_warden", "hero_warwidow",
  "hero_wink", "hero_witchqueen", "hero_wormview", "hero_yawn", "hero_yoke",
]);
export const hasFoil = (def: CardDef): boolean => def.heroic && FOIL_EDITION_IDS.has(def.id);
export const artFormat = (def: CardDef): "portrait" | "landscape" | "panel" =>
  (def.artId ?? def.id) === "hero_sultana" ? "landscape" : (def.artId ?? def.id) === "spit_resin" ? "panel" : "portrait";
export function foilPrint(id: string): { variant: number; seed: number; name: string } {
  const seed = hashString(id);
  const names = ["Опал и серебро", "Медное золото", "Аметист", "Холодная сталь", "Нефрит", "Старинное золото"];
  return { seed: seed % 997, variant: seed % names.length, name: names[seed % names.length] };
}
