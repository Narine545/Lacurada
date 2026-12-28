import type { BoardFrame, BoardUnit, CardDef, DeckEntry, Side, SigilId } from "./types";

export interface SigilDef { name: string; english: string; mark: string; text: string; power: number }
/** Wiki power levels, NOT a pricing algorithm. Airborne is 0 in the Act I table.
 * References and deliberate route adaptations: docs/RULES.md. */
export const SIGILS: Record<SigilId, SigilDef> = {
  airborne: { name: "Полёт", english: "Airborne", mark: "↑", power: 0, text: "Бьёт по весам поверх существа напротив. Высокий прыжок останавливает полёт." },
  mightyLeap: { name: "Высокий прыжок", english: "Mighty Leap", mark: "⋀", power: 1, text: "Перехватывает летающих существ в своей линии." },
  touchOfDeath: { name: "Касание смерти", english: "Touch of Death", mark: "†", power: 4, text: "Любой положительный урон существу смертелен. Каменное тело невосприимчиво." },
  sharpQuills: { name: "Острые иглы", english: "Sharp Quills", mark: "✳", power: 2, text: "При получении удара наносит атакующему 1 ответный урон, даже если погибает." },
  boneKing: { name: "Костяной король", english: "Bone King", mark: "♙", power: 2, text: "Собственная смерть даёт 4 кости вместо одной. Жертва тоже считается." },
  worthySacrifice: { name: "Достойная жертва", english: "Worthy Sacrifice", mark: "Ⅲ", power: 2, text: "При жертвоприношении даёт 3 крови вместо одной. Кровь не накапливается." },
  manyLives: { name: "Много жизней", english: "Many Lives", mark: "∞", power: 4, text: "Даёт кровь, но не погибает при жертве. Занятая ею линия не освобождается; кость не выдаётся." },
  unkillable: { name: "Неумирающий", english: "Unkillable", mark: "↻", power: 2, text: "После гибели возвращает в руку полную копию. Противник возвращает её в свой резерв." },
  bifurcated: { name: "Двойной разрез", english: "Bifurcated Strike", mark: "⋎", power: 4, text: "Вместо линии напротив атакует две соседние: слева и справа. За краем стола удара нет." },
  trifurcated: { name: "Тройной разрез", english: "Trifurcated Strike", mark: "⋔", power: 5, text: "Атакует линии слева, напротив и справа. За краем стола удара нет." },
  leader: { name: "Вожак", english: "Leader", mark: "⚑", power: 3, text: "Союзники в двух соседних линиях получают +1 к атаке. Бонус исчезает вместе с вожаком." },
  stinky: { name: "Зловоние", english: "Stinky", mark: "≋", power: 2, text: "Существо напротив теряет 1 атаки, но не ниже нуля. Каменное тело невосприимчиво." },
  waterborne: { name: "Под водой", english: "Waterborne", mark: "≈", power: 1, text: "В ход противника уходит под воду: входящие атаки проходят прямо по весам." },
  boneDigger: { name: "Могильщик", english: "Bone Digger", mark: "⚒", power: 2, text: "В конце вашего хода, после атак, приносит 1 кость, если ещё жив." },
  sprinter: { name: "Бегун", english: "Sprinter", mark: "➝", power: 1, text: "После своих атак сдвигается в соседнюю пустую линию. У препятствия меняет направление." },
  brittle: { name: "Хрупкий", english: "Brittle", mark: "×", power: -2, text: "После своей серии атак погибает. При нулевой атаке не срабатывает." },
  burrower: { name: "Землекоп", english: "Burrower", mark: "⌒", power: 1, text: "Переходит в пустую атакуемую линию, чтобы перехватить удар. Полёт перехватывает только с Высоким прыжком." },
  guardian: { name: "Страж", english: "Guardian", mark: "⛨", power: 1, text: "Когда противник выставляет существо напротив пустой линии, переходит туда." },
  repulsive: { name: "Отторжение", english: "Repulsive", mark: "⊘", power: 4, text: "Противник не может ударить это существо. Полёт и погружение всё ещё позволяют бить по весам." },
  scavenger: { name: "Падальщик", english: "Scavenger", mark: "⌁", power: 2, text: "Пока находится на столе, даёт вам 1 кость за каждое погибшее существо противника." },
  madeOfStone: { name: "Каменное тело", english: "Made of Stone", mark: "▱", power: 2, text: "Невосприимчиво к Касанию смерти и Зловонию. Обычный урон получает полностью." },
};

export const hasSigil = (card: { defId: string }, id: SigilId, defs: Record<string, CardDef>): boolean => defs[card.defId].sigils.includes(id);
export function cardPower(def: CardDef, bonus?: Pick<DeckEntry, "attackBonus" | "healthBonus">): number {
  return 2 * (def.attack + (bonus?.attackBonus ?? 0)) + def.health + (bonus?.healthBonus ?? 0) + def.sigils.reduce((sum, id) => sum + SIGILS[id].power, 0);
}
export const maxHealth = (unit: DeckEntry, defs: Record<string, CardDef>): number => defs[unit.defId].health + unit.healthBonus;
export function attackValue(unit: BoardUnit, side: Side, lane: number, frame: BoardFrame, defs: Record<string, CardDef>): number {
  const own = side === "player" ? frame.playerBoard : frame.enemyBoard;
  const opposing = (side === "player" ? frame.enemyBoard : frame.playerBoard)[lane];
  let value = defs[unit.defId].attack + unit.attackBonus;
  for (const i of [lane - 1, lane + 1]) if (own[i] && hasSigil(own[i]!, "leader", defs)) value++;
  if (opposing && hasSigil(opposing, "stinky", defs) && !hasSigil(unit, "madeOfStone", defs)) value--;
  return Math.max(0, value);
}
