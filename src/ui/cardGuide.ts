import type { CardDef } from "../game/types";

export interface PaymentContext { bones: number; blood: number; selected: boolean; drawPending: boolean }
export interface CardGuide { kind: "blood" | "bones" | "free"; label: string; cost: string; explanation: string; progress: string; summary: string }
const plural = (n: number, one: string, few: string, many: string): string => n % 100 >= 11 && n % 100 <= 14 ? many : n % 10 === 1 ? one : n % 10 >= 2 && n % 10 <= 4 ? few : many;
export function cardGuide(def: CardDef, context: PaymentContext): CardGuide {
  const { bones, blood, selected, drawPending } = context;
  if (!def.cost || def.costType === "free") return {
    kind: "free", label: "БЕЗ ЖЕРТВ", cost: "Бесплатно",
    explanation: "Ни кровь, ни кости не нужны. Выбери карту и свободную линию.",
    progress: drawPending ? "Сначала возьми карту из одной из стопок справа." : "Можно выставить сразу.",
    summary: drawPending ? "Сначала добор справа." : "Ни кровь, ни кости не нужны.",
  };
  if (def.costType === "bones") return {
    kind: "bones", label: "БЕЗ ЖЕРТВ · ЗА КОСТИ", cost: `${def.cost} ${plural(def.cost,"кость","кости","костей")}`,
    explanation: "Платишь накопленными костями. Отмечать существ в жертву не нужно.",
    progress: drawPending ? "Сначала добор справа." : `У тебя ${bones}. ${bones >= def.cost ? "Костей достаточно." : `Не хватает ${def.cost - bones}. Кости остаются от гибели твоих существ.`}`,
    summary: drawPending ? "Сначала добор справа." : `Кости: ${bones} / ${def.cost}. ${bones >= def.cost ? "Хватает." : `Не хватает ${def.cost-bones}.`}`,
  };
  return {
    kind: "blood", label: "НУЖНЫ ЖЕРТВЫ", cost: `${def.cost} ${plural(def.cost,"кровь","крови","крови")}`,
    explanation: "Отметь своих существ на столе. Жертвы спишутся только после выбора линии.",
    progress: drawPending ? "Сначала добор справа." : selected ? `Выбрано крови: ${blood} / ${def.cost}. ${blood >= def.cost ? "Теперь выбери подсвеченную линию." : "Отметь жертвы на своей стороне."}` : "Обычная жертва даёт 1 кровь. Достойная жертва — 3.",
    summary: drawPending ? "Сначала добор справа." : selected ? `Кровь: ${blood} / ${def.cost}. ${blood >= def.cost ? "Выбери линию." : "Отметь жертвы."}` : "Обычная жертва: 1 кровь · достойная: 3.",
  };
}
