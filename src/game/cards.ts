import type { CardDef } from "./types";

/* ------------------------------------------------------------------ */
/*  LACURADA — card library (25 cards + starter kit)                   */
/*  Palette follows the Vermis references: acid lime, arterial red,    */
/*  bone white and tomb teal on near-black.                            */
/* ------------------------------------------------------------------ */

export const CARDS: Record<string, CardDef> = {
  rusted_blade: {
    id: "rusted_blade", name: "Ржавый клинок", type: "attack", rarity: "common",
    cost: 1, damage: 6, target: "enemy", icon: "sword", accent: "#c8d6c0",
    text: "Нанесите 6 урона.",
    flavor: "Он помнит тепло руки, которая его бросила.",
  },
  bone_strike: {
    id: "bone_strike", name: "Костяной удар", type: "attack", rarity: "common",
    cost: 1, damage: 7, rot: 1, target: "enemy", icon: "bone", accent: "#e8e3c8",
    text: "7 урона. Гниение 1.",
    flavor: "Кость входит в кость — и не выходит.",
  },
  spit_resin: {
    id: "spit_resin", name: "Плевок смолы", type: "attack", rarity: "common",
    cost: 1, damage: 4, rot: 3, target: "enemy", icon: "claw", accent: "#a8c832",
    text: "4 урона. Гниение 3.",
    flavor: "Смола пахнет детством и пожарами.",
  },
  pilgrim_mace: {
    id: "pilgrim_mace", name: "Дубина паломника", type: "attack", rarity: "common",
    cost: 1, damage: 5, weak: 1, target: "enemy", icon: "mace", accent: "#d8c890",
    text: "5 урона. Слабость 1.",
    flavor: "Паломник молился этой дубиной. Долго.",
  },
  thief_dagger: {
    id: "thief_dagger", name: "Кинжал гоблина-рыцаря", type: "attack", rarity: "common",
    cost: 0, damage: 3, killDraw: true, target: "enemy", icon: "hook", accent: "#9fd8c8",
    text: "3 урона. Если убивает — вытяните 1 карту.",
    flavor: "Ударь первым. Подстава — тоже честь.",
  },
  ashen_shield: {
    id: "ashen_shield", name: "Пепельный щит", type: "skill", rarity: "common",
    cost: 1, block: 9, target: "self", icon: "shield", accent: "#b9c4c9",
    text: "Блок 9.",
    flavor: "Пепел тех, кто стоял до тебя.",
  },
  crack_in_stone: {
    id: "crack_in_stone", name: "Трещина в камне", type: "skill", rarity: "common",
    cost: 1, block: 6, draw: 1, target: "self", icon: "door", accent: "#7fb8a8",
    text: "Блок 6. Вытяните 1 карту.",
    flavor: "Сквозь трещину видно то, чего нет.",
  },
  candle_crypt: {
    id: "candle_crypt", name: "Свеча в склепе", type: "skill", rarity: "common",
    cost: 0, block: 4, draw: 1, exhaust: true, target: "self", icon: "candle", accent: "#ffd75e",
    text: "Блок 4. Вытяните 1 карту. Исчерпывается.",
    flavor: "Два факела мерцают на дальней стене.",
  },
  lantern_oath: {
    id: "lantern_oath", name: "Клятва фонаря", type: "skill", rarity: "common",
    cost: 1, block: 4, energy: 1, exhaust: true, target: "self", icon: "flame", accent: "#ffb63e",
    text: "Блок 4. +1 уголь. Исчерпывается.",
    flavor: "Свет — это долг. Плати вовремя.",
  },
  grave_prayer: {
    id: "grave_prayer", name: "Молитва у колодца", type: "skill", rarity: "common",
    cost: 1, draw: 2, target: "self", icon: "hands", accent: "#b7e64a",
    text: "Вытяните 2 карты.",
    flavor: "Труп у колодца заворожён отражением добычи.",
  },
  swamp_sickle: {
    id: "swamp_sickle", name: "Серп серебряного болота", type: "attack", rarity: "uncommon",
    cost: 1, damage: 6, bonusIfRot: 4, rot: 2, target: "enemy", icon: "reed", accent: "#c8e8d8",
    text: "6 урона (+4, если враг гниёт). Гниение 2.",
    flavor: "Болото не спит. Оно ждёт, пока уснёшь ты.",
  },
  deep_prayer: {
    id: "deep_prayer", name: "Молитва Глубин", type: "skill", rarity: "uncommon",
    cost: 1, block: 3, draw: 2, target: "self", icon: "eye", accent: "#9fe870",
    text: "Блок 3. Вытяните 2 карты.",
    flavor: "Не смотри вверх. Особенно сейчас.",
  },
  ghost_mirror: {
    id: "ghost_mirror", name: "Зеркало призрака", type: "skill", rarity: "uncommon",
    cost: 1, block: 7, weak: 2, target: "enemy", icon: "mirror", accent: "#d8e8ea",
    text: "Блок 7. Слабость 2 врагу.",
    flavor: "В зеркале враг видит себя — и слабеет.",
  },
  necropolis_bell: {
    id: "necropolis_bell", name: "Колокол некрополя", type: "attack", rarity: "uncommon",
    cost: 2, damage: 14, vulnerable: 2, target: "enemy", icon: "bell", accent: "#8fd0b8",
    text: "14 урона. Уязвимость 2.",
    flavor: "Колокол звонит только по тем, кто ещё жив.",
  },
  dead_hand: {
    id: "dead_hand", name: "Рука мертвеца", type: "skill", rarity: "uncommon",
    cost: 1, energy: 2, draw: 1, selfDamage: 3, target: "self", icon: "hands", accent: "#e04a3a",
    text: "+2 угля. Вытяните 1 карту. Потеряйте 3 HP.",
    flavor: "Мёртвые щедры. Мёртвые не считают.",
  },
  bone_to_bone: {
    id: "bone_to_bone", name: "Кости к костям", type: "attack", rarity: "uncommon",
    cost: 1, damage: 4, hits: 2, rot: 1, target: "enemy", icon: "skull", accent: "#e8ddb0",
    text: "Дважды по 4 урона. Гниение 1.",
    flavor: "Греметь будет весь склеп.",
  },
  flame_watch: {
    id: "flame_watch", name: "Стража пламени", type: "power", rarity: "uncommon",
    cost: 1, flameGuard: 4, exhaust: true, target: "self", icon: "flame", accent: "#ff9a3e",
    text: "Сила: в начале каждого хода +4 блока.",
    flavor: "Чтобы сохранить свет, надо сторожить пламя.",
  },
  reader_devour: {
    id: "reader_devour", name: "Поглотить страницу", type: "attack", rarity: "rare",
    cost: 2, damage: 16, healOnHit: 8, target: "enemy", icon: "book", accent: "#b7e64a",
    text: "16 урона. Лечит вас на 8 HP.",
    flavor: "Из её страниц вылилось нечто огромное и голодное.",
  },
  dead_sun: {
    id: "dead_sun", name: "Солнце мертвеца", type: "attack", rarity: "rare",
    cost: 3, damage: 18, vulnerable: 2, weak: 2, target: "enemy", icon: "sun", accent: "#ff4a3a",
    text: "18 урона. Уязвимость 2. Слабость 2.",
    flavor: "Красное солнце с лицом. Оно смотрит в ответ.",
  },
  immortal_blade: {
    id: "immortal_blade", name: "Клинок бессмертных", type: "attack", rarity: "rare",
    cost: 2, damage: 9, hits: 3, target: "enemy", icon: "star", accent: "#d8f4ff",
    text: "Трижды по 9 урона.",
    flavor: "Он свистит при взмахе. Второй — молчит, но светится.",
  },
  blind_fury: {
    id: "blind_fury", name: "Слепая ярость", type: "attack", rarity: "rare",
    cost: 1, damage: 5, perDebuffDamage: 4, target: "enemy", icon: "eye", accent: "#ff6a4a",
    text: "5 урона (+4 за каждое проклятие на враге).",
    flavor: "Каменный учёный не видел — и потому знал.",
  },
  deep_reader: {
    id: "deep_reader", name: "Читатель Глубин", type: "power", rarity: "rare",
    cost: 2, drawBonus: 1, emberBonus: 1, exhaust: true, target: "self", icon: "book", accent: "#a8ff8a",
    text: "Сила: +1 карта в руку, +1 уголь каждый ход.",
    flavor: "Книга дочитала читателя.",
  },
  ash_to_ash: {
    id: "ash_to_ash", name: "Пепел к пеплу", type: "skill", rarity: "rare",
    cost: 2, block: 18, heal: 4, exhaust: true, target: "self", icon: "star", accent: "#cfd8c8",
    text: "Блок 18. Лечит 4 HP. Исчерпывается.",
    flavor: "Прах возвращён. Долг закрыт.",
  },
  cinnabar_vow: {
    id: "cinnabar_vow", name: "Киноварный обет", type: "power", rarity: "rare",
    cost: 1, strength: 2, selfDamage: 3, exhaust: true, target: "self", icon: "crown", accent: "#c87960",
    text: "Сила +2 до конца боя. Потеряйте 3 HP. Исчерпывается.",
    flavor: "Святая забирает не душу. Только то, что держит её внутри.",
  },
  witch_tongue: {
    id: "witch_tongue", name: "Отрежь язык ведьмы", type: "skill", rarity: "rare",
    cost: 1, weak: 3, vulnerable: 1, exhaust: true, target: "enemy", icon: "tongue", accent: "#ff5a7a",
    text: "Слабость 3. Уязвимость 1. Исчерпывается.",
    flavor: "Встретив голову ведьмы, помни: отрежь ей язык.",
  },
};

export const STARTER_DECK: string[] = [
  "rusted_blade", "rusted_blade", "rusted_blade", "rusted_blade",
  "ashen_shield", "ashen_shield", "ashen_shield",
  "pilgrim_mace", "candle_crypt", "grave_prayer",
];

export const REWARD_POOL: CardDef[] = Object.values(CARDS).filter(
  (c) => c.rarity !== "curse",
);

export function cardDef(id: string): CardDef {
  const def = CARDS[id];
  if (!def) throw new Error(`unknown card ${id}`);
  return def;
}

/** Roll three distinct reward cards, weighted by rarity. */
export function rollRewards(rng: () => number, count = 3): CardDef[] {
  const picked: CardDef[] = [];
  const pool = [...REWARD_POOL];
  while (picked.length < count && pool.length > 0) {
    const total = pool.reduce(
      (s, c) => s + (c.rarity === "rare" ? 1 : c.rarity === "uncommon" ? 3 : 6),
      0,
    );
    let r = rng() * total;
    let idx = 0;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].rarity === "rare" ? 1 : pool[i].rarity === "uncommon" ? 3 : 6;
      if (r <= 0) { idx = i; break; }
    }
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}
