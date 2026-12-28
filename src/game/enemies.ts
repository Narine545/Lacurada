import type { EnemyDef } from "./types";

/* ------------------------------------------------------------------ */
/*  LACURADA — bestiary. Names & places are taken from the Vermis      */
/*  loreGB (Plastiboo / Hollow Press): Greengrave, the Silver Swamp,  */
/*  the Pestilent Mines, Green Sun Ruins, the Lost Paladin, the       */
/*  Hemlet's Beast — and the King of Bile, that vile tyrant.          */
/* ------------------------------------------------------------------ */

export interface DepthInfo {
  depth: string;
  place: string;
  placeEn: string;
  whisper: string;
}

export const DEPTHS: DepthInfo[] = [
  { depth: "I", place: "Могильник Гринграйв", placeEn: "GREENGRAVE",
    whisper: "Двое факелов мерцают на дальней стороне комнаты, в которой ты сидишь. Ноги затекли, но остальное медленно понимает тупую боль и сырой воздух каменной палаты." },
  { depth: "II", place: "Серебряное болото", placeEn: "SILVER SWAMP",
    whisper: "Болото не даёт спать — а потом не отпускает тех, кто уснул. Закрой глаза, если услышишь пение." },
  { depth: "III", place: "Чумные рудники", placeEn: "PESTILENT MINES",
    whisper: "Здесь добывали не руду, а тишину. Тишина кончилась." },
  { depth: "IV", place: "Забытые леса", placeEn: "FORBIDDEN WOODS",
    whisper: "Мост через Флейтвуд давно сгнил. Дорога смотрит на тебя, не мигая." },
  { depth: "V", place: "Развалины Зелёного Солнца", placeEn: "GREEN SUN RUINS",
    whisper: "Камень учёный, слепой от скал, привязанных к лицу на века, всё ещё помнит дорогу вниз." },
  { depth: "VI", place: "Мост павшего паладина", placeEn: "THE BRIDGE KNIGHT",
    whisper: "Он стоит посреди моста и ждёт. Он всегда ждал. Это всё, что от него осталось ждать." },
  { depth: "VII", place: "Яма Гемлета", placeEn: "THE HEMLET'S PIT",
    whisper: "Не смотри ему в глаза. Камень на коже — не самое страшное, что он дарит." },
  { depth: "VIII", place: "Лост-Сити. Трон Желчи", placeEn: "LOST CITY BOOKS",
    whisper: "И король Желчи, тот мерзкий тиран, боялся Читателя, ибо из её страниц вылилось нечто огромное и голодное." },
];

const LORE: Omit<EnemyDef, "deck" | "opening">[] = [
  {
    id: "dubious_friend", name: "Сомнительный друг", title: "THE DUBIOUS FRIEND",
    archetype: "dubious", accent: "#b7e64a",
    intro: "Человекоподобная фигура танцует и подрагивает в темноте. Он рад тебе. Наверное.",
    flavor: "«Приятель! Какой приятный сюрприз!» — он не перестаёт улыбаться. У него нет лица, ради которого улыбаются.",
  },
  {
    id: "false_witch", name: "Ложная ведьма", title: "THE FALSE WITCH",
    archetype: "witch", accent: "#ff5a7a",
    intro: "Голова ведьмы живёт без тела и летает на собственных волосах. Язык длиннее, чем должно быть.",
    flavor: "Встретив голову ведьмы, помни: отрежь ей язык. Дети — деликатес среди ведьм.",
  },
  {
    id: "goblin_knight", name: "Гоблин-рыцарь", title: "THE GOBLIN KNIGHT",
    archetype: "goblin", accent: "#9fd8c8",
    intro: "Рыцарь в доспехах, с ухмыляющейся мордой гоблина на шлеме. Глаза — как у хамелеона.",
    flavor: "Сними шлем после победы — и увидишь человека. Гоблины Вермиса когда-то были цивилизацией.",
  },
  {
    id: "stench_champion", name: "Чемпион вони", title: "THE STENCH CHAMPION",
    archetype: "stench", accent: "#a8c832",
    intro: "Сшитое из трупов тело движется странно по-человечески, пытаясь подражать воину, которым было когда-то.",
    flavor: "Он не осознаёт своего нового тела. Ты — осознаёшь его запах.",
  },
  {
    id: "ghost_mother", name: "Мать-призрак", title: "GHOST MOTHER (WITH NEWBORN)",
    archetype: "ghostMother", accent: "#d8e8ea",
    intro: "Она качает новорожденного, которого нет. Новорожденный качает её в ответ.",
    flavor: "Прислушайся: колыбельная слышна даже тем, у кого нет ушей.",
  },
  {
    id: "lost_paladin", name: "Падший паладин", title: "THE LOST PALADIN",
    archetype: "paladin", accent: "#cfd8c8", elite: true,
    intro: "Рыцарь в полном доспехе стоит на мосту. Он был славой. Теперь он — страж.",
    flavor: "«Береги пламя, — говорит его поза. — Остальное сгорело само.»",
  },
  {
    id: "hemlets_beast", name: "Зверь Гемлета", title: "THE HEMLET'S BEAST",
    archetype: "hemlet", accent: "#ff4a3a", elite: true,
    intro: "Зверь из ямы в руинах Зелёного Солнца. Его глаза превращают кожу в камень.",
    flavor: "Игра подразумевает возможность закрыть глаза. Иногда это единственный способ играть дальше.",
  },
  {
    id: "king_of_bile", name: "Король Желчи", title: "THE KING OF BILE",
    archetype: "kingOfBile", accent: "#ff3a2a", boss: true,
    intro: "И король Желчи, тот мерзкий тиран, страшился Читателя. Восемь красных рук тянутся к коронам, которых нет.",
    flavor: "«…ибо из её страниц вылилось нечто огромное и голодное». Это нечто — ты. Дочитай его до конца.",
  },
];


const DECKS: string[][] = [
  ["rusted_blade", "pilgrim_mace", "dead_hand", "rusted_blade", "hero_dubious", "pilgrim_mace", "dead_hand", "rusted_blade"],
  ["hero_witch", "hero_harpy", "spit_resin", "pilgrim_mace", "hero_doll", "hero_harpy", "rusted_blade", "hero_witch"],
  ["hero_goblin", "rusted_blade", "hero_archer", "hero_duelist", "pilgrim_mace", "hero_goblin", "mine_cage", "hero_archer"],
  ["hero_stench", "hero_headsman", "bone_cart", "spit_resin", "hero_hunchback", "hero_headsman", "hero_stench", "rusted_blade"],
  ["hero_ghostmother", "hero_ghostcaptain", "dead_hand", "hero_gravedigger", "hero_ghostmother", "hero_mothmadonna", "hero_ghostcaptain", "dead_hand"],
  ["hero_paladin", "hero_archer", "hero_hornblower", "hero_warwidow", "hero_guardian", "hero_paladin", "hero_duelist", "hero_archer", "hero_paladin", "hero_warwidow"],
  ["hero_hemlet", "hero_gorgon", "hero_reaper", "hero_hunchback", "hero_hemlet", "hero_gargoyle", "hero_barbarian", "hero_gorgon", "hero_sphinx", "hero_archer"],
  ["hero_regent", "hero_warwidow", "hero_nightqueen", "hero_necromancer", "hero_paladin", "hero_headsman", "hero_regent", "hero_hemlet", "hero_king", "hero_goblin", "hero_warwidow", "hero_nightqueen"],
];
// The last two accelerate through double waves after the opening. A Grizzly
// plus an Adder on turn one would demand the resources of a much longer map;
// this eight-encounter route instead gives the Reader a setup turn.
export const ENCOUNTERS: EnemyDef[] = LORE.map((lore, index) => ({
  ...lore, deck: DECKS[index],
  opening: index === 0 ? [{ lane: 1, defId: "pilgrim_mace" }]
    : index === 5 ? [{ lane: 1, defId: DECKS[index][0] }, { lane: 3, defId: DECKS[index][1] }]
    : [{ lane: index >= 6 ? 1 : index % 4, defId: DECKS[index][0] }],
  doubleQueue: index >= 6,
}));
export const encounterAt = (index: number): EnemyDef => ENCOUNTERS[Math.max(0, Math.min(index, ENCOUNTERS.length - 1))];
