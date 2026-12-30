import type { BoardUnit } from "../game/types";
import { cardDef } from "../game/cards";
import { unitHas } from "../game/combatEngine";

export interface SacrificePrint { state:"available"|"marked"|"locked"; blood:number; retained:boolean }
/** Presentation only. Eligibility uses exactly the same definitions/sigils as
 * the payment engine, including Many Lives and Worthy Sacrifice. */
export function sacrificePrint(unit:BoardUnit,active:boolean,marked:boolean):SacrificePrint|undefined {
  if(!active)return;
  if(!cardDef(unit.defId).sacrificable)return {state:"locked",blood:0,retained:false};
  return {state:marked?"marked":"available",blood:unitHas(unit,"worthySacrifice")?3:1,retained:unitHas(unit,"manyLives")};
}
