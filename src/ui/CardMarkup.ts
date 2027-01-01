import { cardArtURL, cardThumbnailURL } from "../scene/textures";
import { hasFoil, foilPrint, artFormat } from "./cardAppearance";
import type { BoardUnit, CardDef, DeckEntry, SigilId } from "../game/types";
import { hashString } from "../game/types";
import { SIGILS, cardPower } from "../game/sigils";
import { costLabel } from "../game/cards";
import { unitSigils } from "../game/combatEngine";
import { icon } from "./icons";

export const RARITY_RU = { common: "Обычная", uncommon: "Необычная", rare: "Редкая", token: "Спутник" };
export const sigilHTML = (id: SigilId): string => `<span class="sigil-mark" title="${SIGILS[id].name}: ${SIGILS[id].text}" aria-label="${SIGILS[id].name}">${SIGILS[id].mark}</span>`;
export interface CardOptions {
  uid?: number; selected?: boolean; playable?: boolean; big?: boolean; compact?: boolean; index?: number;
  unit?: BoardUnit; bonus?: DeckEntry; attack?: number; eager?: boolean; thumbnail?:boolean;
}
export function cardHTML(def: CardDef, opts: CardOptions = {}): string {
  const interactive = opts.uid !== undefined, tag = interactive ? "button" : opts.compact ? "span" : "article";
  const seed = hashString(def.id), foil = hasFoil(def), print = foilPrint(def.id);
  const attack = opts.attack ?? def.attack + (opts.bonus?.attackBonus ?? opts.unit?.attackBonus ?? 0);
  const health = opts.unit?.health ?? def.health + (opts.bonus?.healthBonus ?? 0);
  const sigils = opts.unit ? unitSigils(opts.unit) : def.sigils;
  const a11y = `${def.name}. Атака ${attack}, здоровье ${health}. Цена: ${costLabel(def)}. ${sigils.map(id => `${SIGILS[id].name}: ${SIGILS[id].text}`).join(" ")}`;
  return `<${tag} ${interactive ? `type="button" data-uid="${opts.uid}" aria-pressed="${!!opts.selected}" aria-label="${a11y}"` : ""}
    class="hcard rarity-${def.rarity} ${def.heroic ? "heroic" : ""} finish-${foil ? "foil" : "matte"} art-${artFormat(def)} ${opts.big ? "big" : ""} ${opts.compact ? "compact" : ""} ${opts.selected ? "selected" : ""} ${opts.playable === false ? "unplayable" : ""}"
    data-card-id="${def.id}" data-finish="${foil ? "foil" : "matte"}" style="--foil-angle:${seed % 150 + 15}deg;--foil-delay:-${seed % 19}s;--card-angle:${((opts.index ?? 0) % 2 ? 1 : -1) * 1.4}deg">
    <span class="card-leaf">
      <span class="hart-wrap"><img class="hart" src="${opts.thumbnail?cardThumbnailURL(def):cardArtURL(def)}" alt="" draggable="false" width="360" height="540" loading="${interactive || opts.eager ? "eager" : "lazy"}" decoding="async" fetchpriority="${opts.eager?"high":"auto"}"/></span>
      <span class="card-registration ${foil ? "foil-surface" : ""}" ${foil ? `data-seed="${print.seed}" data-variant="${print.variant}"` : ""} aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span class="card-heading"><span class="card-edition">${foil ? "✧" : def.heroic ? "◇" : "†"}</span><span class="cost cost-${def.costType}">${def.cost || "·"}${icon(def.costType === "blood" ? "blood" : def.costType === "bones" ? "bone" : "ember")}<span class="sr-only">${costLabel(def)}</span></span></span>
      <span class="card-copy"><span class="cname">${def.name}</span><span class="card-sigils">${sigils.map(sigilHTML).join("") || '<span class="no-sigil">—</span>'}</span>${!opts.compact ? `<span class="ctext">${sigils.length ? sigils.map(id => SIGILS[id].name).join(" · ") : def.id === "ember" ? "Бесплатная жертва" : "Без печатей"}</span>` : ""}</span>
      <span class="card-bottom"><span class="card-stat attack-stat ${attack > def.attack ? "enhanced" : ""}">${icon("sword")}<b>${attack}</b></span>${interactive ? `<kbd>${(opts.index ?? 0) < 9 ? (opts.index ?? 0) + 1 : ""}</kbd>` : `<span class="card-rarity" title="${RARITY_RU[def.rarity]}">${def.rarity === "rare" ? "✦" : def.rarity === "uncommon" ? "◇" : "·"}</span>`}<span class="card-stat health-stat ${health < def.health + (opts.unit?.healthBonus ?? opts.bonus?.healthBonus ?? 0) ? "wounded" : ""}"><b>${health}</b>${icon("heart")}</span></span>
    </span>
  </${tag}>`;
}
export function powerExplanation(def: CardDef, bonus?: DeckEntry): string {
  const attack = def.attack + (bonus?.attackBonus ?? 0), health = def.health + (bonus?.healthBonus ?? 0);
  return `2 × ${attack} атаки + ${health} здоровья + ${def.sigils.reduce((n, id) => n + SIGILS[id].power, 0)} печатей = ${cardPower(def, bonus)}. Это справочная оценка, не формула цены и не гарантия баланса.`;
}
