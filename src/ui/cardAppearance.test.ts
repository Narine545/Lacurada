import { describe, expect, it } from "vitest";
import { CARDS } from "../game/cards";
import { CLASSIC_HERO_SCENES, FOIL_EDITION_IDS, hasFoil, foilPrint, artFormat } from "./cardAppearance";
import { cardHTML } from "./CardMarkup";

describe("opaque artwork and the explicit portrait finish allowlist", () => {
  it("coats only the 135 reviewed portraits, never a guessed hero_ prefix, rarity, or an old scene", () => {
    expect(FOIL_EDITION_IDS.size).toBe(135); expect(CLASSIC_HERO_SCENES.size).toBe(12);
    expect(Object.values(CARDS).filter(hasFoil)).toHaveLength(135);
    for (const id of FOIL_EDITION_IDS) { expect(CARDS[id]?.heroic, id).toBe(true); expect(CLASSIC_HERO_SCENES.has(id)).toBe(false); }
    for (const id of CLASSIC_HERO_SCENES) expect(hasFoil(CARDS[id]), id).toBe(false);
    for (const id of ["hero_piper", "hero_paladin", "pilgrim_mace", "worm_crown", "cinnabar_vow"]) expect(cardHTML(CARDS[id])).not.toContain("foil-surface");
    expect(hasFoil({ ...CARDS.hero_huntress, id: "hero_unknown_future_plate" })).toBe(false);
  });
  it("never masks, keys, screens or removes pixels from any of the 201 original image elements", () => {
    for (const def of Object.values(CARDS)) {
      const html=cardHTML(def,{big:true});
      const image=html.match(/<img\b[^>]+>/)?.[0]; expect(image,def.id).toBeTruthy();
      expect(image,def.id).not.toMatch(/style=|mask|filter|blend/);
      expect(html,def.id).toContain(`data-finish="${hasFoil(def)?"foil":"matte"}"`);
      expect(html,def.id).toContain("card-registration");
      expect(html.includes("foil-surface"),def.id).toBe(hasFoil(def));
    }
  });
  it("identifies the two exceptional source aspect ratios rather than cropping them into a portrait", () => {
    expect(Object.values(CARDS).filter(c=>artFormat(c)!=="portrait").map(c=>c.id).sort()).toEqual(["hero_sultana","spit_resin"]);
    expect(cardHTML(CARDS.hero_sultana)).toContain("art-landscape");expect(cardHTML(CARDS.spit_resin)).toContain("art-panel");
  });
  it("retains distinct, deterministic microfacet plates with no layout- or run-dependent randomness", () => {
    expect(new Set([...FOIL_EDITION_IDS].map(id=>foilPrint(id).variant)).size).toBe(6);
    expect(new Set([...FOIL_EDITION_IDS].map(id=>foilPrint(id).seed)).size).toBeGreaterThan(100);
    expect(foilPrint("hero_double")).toEqual(foilPrint("hero_double"));
  });
});
