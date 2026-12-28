import type { CardDef, DeckEntry, Rarity } from "./types";
import { HERO_PLATES } from "./heroCatalogue";
import { TEMPLATES, type TemplateId } from "./cardTemplates";
import { SIGILS } from "./sigils";

const PLATES: readonly (readonly [string, string, TemplateId])[] = [
  ["ash_to_ash", "Пепел к пеплу", "goat"],
  ["ashen_shield", "Пепельный щит", "moleman"],
  ["bile_throne", "Трон Желчи", "urayuli"],
  ["blind_fury", "Слепая ярость", "mantis"],
  ["bone_cart", "Костяная повозка", "ratKing"],
  ["bone_strike", "Костяной удар", "skeleton"],
  ["bone_to_bone", "Кости к костям", "roach"],
  ["brown_note", "Нота из-под камня", "skunk"],
  ["candle_crypt", "Свеча в склепе", "goat"],
  ["chained_grimoire", "Закованный гримуар", "porcupine"],
  ["closed_eyes", "Закрытые глаза", "mole"],
  ["crack_in_stone", "Трещина в камне", "mole"],
  ["dead_hand", "Рука мертвеца", "skeleton"],
  ["dead_sun", "Солнце мертвеца", "vulture"],
  ["dead_table", "Мёртвый стол", "digger"],
  ["deep_prayer", "Молитва Глубин", "cat"],
  ["deep_reader", "Читатель Глубин", "mantisGod"],
  ["doll_swordsman", "Кукольный мечник", "mantis"],
  ["empty_bridge", "Пустой мост", "moleman"],
  ["endless_library", "Бесконечная библиотека", "digger"],
  ["eye_vine", "Лоза с глазами", "porcupine"],
  ["flame_shrine", "Святыня огня", "goat"],
  ["flame_watch", "Стража пламени", "hound"],
  ["flooded_catacombs", "Затопленные катакомбы", "otter"],
  ["flutewood_bridge", "Мост Флейтвуда", "elk"],
  ["ghost_mirror", "Зеркало призрака", "roach"],
  ["goblin_reveal", "Под шлемом гоблина", "stoat"],
  ["grave_prayer", "Молитва у колодца", "goat"],
  ["green_necromancer", "Зелёный некромант", "ratKing"],
  ["green_sun", "Зелёное солнце", "raven"],
  ["guidebook_map", "Карта несуществующего мира", "mole"],
  ["hemlet_pit", "Яма Гемлета", "bear"],
  ["immortal_blade", "Клинок бессмертных", "mantisGod"],
  ["knight_serpent", "Рыцарь и змей", "adder"],
  ["lantern_oath", "Клятва фонаря", "stoat"],
  ["mine_cage", "Клеть рудника", "porcupine"],
  ["moth_statue", "Изваяние мотылька", "bat"],
  ["necropolis_bell", "Колокол некрополя", "alpha"],
  ["ouroboros", "Уроборос", "roach"],
  ["pauper_crown", "Корона нищего", "raccoon"],
  ["pilgrim_mace", "Дубина паломника", "frog"],
  ["reader_devour", "Поглотить страницу", "wolf"],
  ["rusted_blade", "Ржавый клинок", "stoat"],
  ["salt_figure", "Соляная фигура", "stone"],
  ["spit_resin", "Плевок смолы", "skunk"],
  ["stone_scholars", "Каменные учёные", "stone"],
  ["swamp_sickle", "Серп серебряного болота", "adder"],
  ["swamp_sleep", "Сон в болоте", "otter"],
  ["the_choir", "Хор под землёй", "alpha"],
  ["thief_dagger", "Кинжал гоблина-рыцаря", "geck"],
  ["well_face", "Лицо в колодце", "otter"],
  ["witch_tongue", "Отрежь язык ведьмы", "adder"],
  ["worm_crown", "Венец червей", "ratKing"],
];

const WHISPERS = [
  "Камень помнит тех, кто не вернулся.", "Не всякое молчание означает согласие.",
  "Эта страница была здесь раньше тебя.", "Пламя не обещало быть тёплым.",
  "Назови её имя — и оставь место за столом.", "В книге нет обратной стороны.",
];
function plate(id: string, name: string, template: TemplateId, index: number): CardDef {
  const base = TEMPLATES[template];
  return { ...base, id, name, heroic: id.startsWith("hero_"), sacrificable: base.sacrificable !== false,
    text: base.sigils.length ? base.sigils.map(id => SIGILS[id].name).join(" · ") : "Без печатей.",
    flavor: WHISPERS[index % WHISPERS.length] };
}

/** 200 imported plates + the original Cinnabar Vow. Tokens live separately. */
export const CARDS: Record<string, CardDef> = Object.fromEntries([
  ...PLATES.map(([id, name, t], i) => plate(id, name, t, i)),
  ...HERO_PLATES.map(([id, name, t], i) => plate(`hero_${id}`, name, t, i + 53)),
  { ...plate("cinnabar_vow", "Киноварный обет", "mantisGod", 0),
    flavor: "Кровь запечатывает страницу. Читатель не отводит взгляда." },
].map(card => [card.id, card]));

export const TOKENS: Record<string, CardDef> = {
  ember: { id: "ember", name: "Уголёк", attack: 0, health: 1, costType: "free", cost: 0, sigils: [], rarity: "token",
    text: "Бесплатная жертва. Даёт 1 кровь и 1 кость при гибели.", flavor: "Маленькая жизнь. Настоящая цена.",
    heroic: false, sacrificable: true, artId: "candle_crypt", reference: "Squirrel (side deck)" },
  starvation: { id: "starvation", name: "Голод", attack: 1, health: 1, costType: "free", cost: 0, sigils: ["repulsive"], rarity: "token",
    text: "Каждый следующий Голод сильнее на 1 / 1. С пятого — полёт; с девятого — гиря на весы.",
    flavor: "В книге больше нечего есть.", heroic: false, sacrificable: false, artId: "dead_table", reference: "Starvation" },
};
export const ALL_CARDS: Record<string, CardDef> = { ...CARDS, ...TOKENS };
export const STARTER_IDS = ["hero_huntress", "hero_gravedigger", "hero_paladin", "hero_archer", "rusted_blade", "hero_alchemist", "hero_crowqueen", "hero_guardian"] as const;
export const deckEntry = (defId: string): DeckEntry => ({ defId, attackBonus: 0, healthBonus: 0 });
export const STARTER_DECK: readonly DeckEntry[] = STARTER_IDS.map(deckEntry);
export const OPENING_HAND = ["hero_huntress", "hero_gravedigger", "hero_paladin"] as const;
export const REWARD_POOL = Object.values(CARDS);
export function cardDef(id: string): CardDef {
  const def = ALL_CARDS[id];
  if (!def) throw new Error(`Unknown plate: ${id}`);
  return def;
}
export function rollRewards(rng: () => number, count = 3, rarity?: Rarity): CardDef[] {
  const pool = REWARD_POOL.filter(card => !rarity || card.rarity === rarity);
  const picked: CardDef[] = [];
  const weight = (card: CardDef) => card.rarity === "rare" ? 1 : card.rarity === "uncommon" ? 3 : 6;
  while (picked.length < count && pool.length) {
    let r = rng() * pool.reduce((sum, card) => sum + weight(card), 0);
    let index = pool.length - 1;
    for (let i = 0; i < pool.length; i++) { r -= weight(pool[i]); if (r < 0) { index = i; break; } }
    picked.push(pool.splice(index, 1)[0]);
  }
  return picked;
}
export const PELT_PRICES = [2, 4, 7] as const;
export const PELT_NAMES = ["Заячья шкура", "Волчья шкура", "Золотая шкура"] as const;
export const rollMarket = (rng: () => number): string[] => (["common", "uncommon", "rare"] as const).map(rarity => rollRewards(rng, 1, rarity)[0].id);
export const costLabel = (def: CardDef): string => def.costType === "blood" ? `${def.cost} крови` : def.costType === "bones" ? `${def.cost} костей` : "бесплатно";
