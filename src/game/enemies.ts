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

export const ENCOUNTERS: EnemyDef[] = [
  {
    id: "dubious_friend", name: "Сомнительный друг", title: "THE DUBIOUS FRIEND",
    hp: 30, archetype: "dubious", accent: "#b7e64a",
    intro: "Человекоподобная фигура танцует и подрагивает в темноте. Он рад тебе. Наверное.",
    flavor: "«Приятель! Какой приятный сюрприз!» — он не перестаёт улыбаться. У него нет лица, ради которого улыбаются.",
    moves: [
      { id: "hug", name: "Душное объятие", icon: "sword", weight: 5, damage: 6, line: "Он обнимает как умеет. Ребрам больно." },
      { id: "jig", name: "Дерганый танец", icon: "buff", weight: 3, strength: 2, line: "Танец становится быстрее. Силы прибывает." },
      { id: "sob", name: "Внезапный плач", icon: "curse", weight: 2, vulnerable: 1, line: "Он плачет — и тебе стыдно за то, как ты открылся." },
    ],
  },
  {
    id: "false_witch", name: "Ложная ведьма", title: "THE FALSE WITCH",
    hp: 42, archetype: "witch", accent: "#ff5a7a",
    intro: "Голова ведьмы живёт без тела и летает на собственных волосах. Язык длиннее, чем должно быть.",
    flavor: "Встретив голову ведьмы, помни: отрежь ей язык. Дети — деликатес среди ведьм.",
    moves: [
      { id: "bite", name: "Укус головы", icon: "sword", weight: 5, damage: 7, line: "Голова кусается с энтузиазмом покойника." },
      { id: "cackle", name: "Хохот", icon: "curse", weight: 3, weak: 2, line: "Хохот режет слух и волю." },
      { id: "dread", name: "Страх", icon: "shield", weight: 2, block: 10, vulnerable: 1, line: "Она прячется за твоим страхом и броней из волос." },
    ],
  },
  {
    id: "goblin_knight", name: "Гоблин-рыцарь", title: "THE GOBLIN KNIGHT",
    hp: 52, archetype: "goblin", accent: "#9fd8c8",
    intro: "Рыцарь в доспехах, с ухмыляющейся мордой гоблина на шлеме. Глаза — как у хамелеона.",
    flavor: "Сними шлем после победы — и увидишь человека. Гоблины Вермиса когда-то были цивилизацией.",
    moves: [
      { id: "stab", name: "Коварный укол", icon: "sword", weight: 5, damage: 8, line: "Укол из тени. Гоблинская честь." },
      { id: "guard", name: "Рыцарская стойка", icon: "shield", weight: 3, block: 12, line: "Он прикрывается как рыцарь. Почти." },
      { id: "rage", name: "Звериная ярость", icon: "buff", weight: 2, strength: 3, line: "Морда на шлеме ухмыляется шире настоящей." },
    ],
  },
  {
    id: "stench_champion", name: "Чемпион вони", title: "THE STENCH CHAMPION",
    hp: 58, archetype: "stench", accent: "#a8c832",
    intro: "Сшитое из трупов тело движется странно по-человечески, пытаясь подражать воину, которым было когда-то.",
    flavor: "Он не осознаёт своего нового тела. Ты — осознаёшь его запах.",
    moves: [
      { id: "slam", name: "Гнилостный удар", icon: "sword", weight: 4, damage: 10, rot: 2, line: "Удар пахнет всем болотным дном сразу." },
      { id: "flail", name: "Размахивания", icon: "sword", weight: 3, damage: 4, hits: 2, line: "Руки машут сами по себе. Все четыре." },
      { id: "bloat", name: "Вздутие", icon: "shield", weight: 2, block: 14, strength: 1, line: "Тело надувается гнилью и бросает её в броню." },
      { id: "vomit", name: "Рвота", icon: "curse", weight: 2, rot: 3, line: "Содержимое чемпиона было когда-то людьми." },
    ],
  },
  {
    id: "ghost_mother", name: "Мать-призрак", title: "GHOST MOTHER (WITH NEWBORN)",
    hp: 62, archetype: "ghostMother", accent: "#d8e8ea",
    intro: "Она качает новорожденного, которого нет. Новорожденный качает её в ответ.",
    flavor: "Прислушайся: колыбельная слышна даже тем, у кого нет ушей.",
    moves: [
      { id: "claw", name: "Материнские когти", icon: "sword", weight: 4, damage: 9, line: "Любовь в Вермисе острая." },
      { id: "lullaby", name: "Колыбельная", icon: "curse", weight: 3, weak: 2, rot: 1, line: "Колыбельная хочется спать. Спать нельзя." },
      { id: "veil", name: "Покровное одеяло", icon: "shield", weight: 3, block: 16, heal: 6, line: "Она укрывает вас троих одеялом савана." },
    ],
  },
  {
    id: "lost_paladin", name: "Падший паладин", title: "THE LOST PALADIN",
    hp: 80, archetype: "paladin", accent: "#cfd8c8", elite: true,
    intro: "Рыцарь в полном доспехе стоит на мосту. Он был славой. Теперь он — страж.",
    flavor: "«Береги пламя, — говорит его поза. — Остальное сгорело само.»",
    moves: [
      { id: "charge", name: "Рывок с моста", icon: "sword", weight: 4, damage: 12, line: "Он несётся, не глядя под ноги." },
      { id: "oath", name: "Клятва", icon: "buff", weight: 3, strength: 3, block: 8, line: "Клятва старше его самих. Она держит доспех." },
      { id: "judge", name: "Приговор", icon: "sword", weight: 3, damage: 5, hits: 2, vulnerable: 1, line: "Приговор выносится дважды." },
      { id: "penance", name: "Покаяние", icon: "shield", weight: 2, block: 14, heal: 6, line: "Он кается. Броня крепче раскаяния." },
    ],
  },
  {
    id: "hemlets_beast", name: "Зверь Гемлета", title: "THE HEMLET'S BEAST",
    hp: 90, archetype: "hemlet", accent: "#ff4a3a", elite: true,
    intro: "Зверь из ямы в руинах Зелёного Солнца. Его глаза превращают кожу в камень.",
    flavor: "Игра подразумевает возможность закрыть глаза. Иногда это единственный способ играть дальше.",
    moves: [
      { id: "gaze", name: "Каменный взгляд", icon: "curse", weight: 4, vulnerable: 2, weak: 1, line: "Не смотри. Ты уже посмотрел." },
      { id: "maul", name: "Растерзать", icon: "sword", weight: 4, damage: 13, line: "Когти размером с человеческие судьбы." },
      { id: "petrify", name: "Окаменение", icon: "sword", weight: 2, damage: 6, hits: 2, rot: 2, line: "Кожа трескается и звенит." },
      { id: "harden", name: "Каменная шкура", icon: "shield", weight: 2, block: 16, strength: 2, line: "Шкура зверя — тоже камень. Везде камень." },
    ],
  },
  {
    id: "king_of_bile", name: "Король Желчи", title: "THE KING OF BILE",
    hp: 128, archetype: "kingOfBile", accent: "#ff3a2a", boss: true, scale: 1.18,
    intro: "И король Желчи, тот мерзкий тиран, страшился Читателя. Восемь красных рук тянутся к коронам, которых нет.",
    flavor: "«…ибо из её страниц вылилось нечто огромное и голодное». Это нечто — ты. Дочитай его до конца.",
    moves: [
      { id: "many_arms", name: "Восемь рук", icon: "sword", weight: 4, damage: 5, hits: 3, line: "Каждая рука находит свою рану.", phase: 1 },
      { id: "crown_grab", name: "Хватка корон", icon: "sword", weight: 4, damage: 12, vulnerable: 1, line: "Он хватает корону — и тебя заодно." },
      { id: "regalia", name: "Роскошь тирана", icon: "shield", weight: 3, block: 18, strength: 2, line: "Доспех тирана помнит все войны." },
      { id: "bile_rain", name: "Дождь желчи", icon: "curse", weight: 3, rot: 4, weak: 1, line: "Желчь льётся. Это его погода." },
      { id: "devour", name: "Пожиратель", icon: "skull", weight: 4, damage: 16, line: "Восемь рук сжимаются в один кулак.", phase: 2 },
      { id: "mace_fall", name: "Падшая булава", icon: "sword", weight: 4, damage: 7, hits: 2, rot: 2, line: "Булава с шипами находит черепа эпох." },
      { id: "hour_of_bile", name: "Час желчи", icon: "skull", weight: 5, damage: 9, hits: 2, vulnerable: 1, line: "Лост-Сити гаснет. Остаётся только он.", phase: 3 },
      { id: "last_crown", name: "Последняя корона", icon: "buff", weight: 3, strength: 4, block: 14, heal: 10, line: "Тиран надевает последнюю корону. Она живая.", phase: 3 },
    ],
  },
];

export function encounterAt(index: number): EnemyDef {
  return ENCOUNTERS[Math.min(index, ENCOUNTERS.length - 1)];
}
