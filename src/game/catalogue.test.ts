import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CARDS, ALL_CARDS, OPENING_HAND, STARTER_DECK, TOKENS, rollMarket, rollRewards } from "./cards";
import { HERO_PLATES } from "./heroCatalogue";
import { SIGILS, cardPower } from "./sigils";
import { ENCOUNTERS } from "./enemies";
import { mulberry32 } from "./types";

const manifest = JSON.parse(readFileSync("docs/art-manifest.json", "utf8"));

describe("the complete imported catalogue", () => {
  it("registers all 200 supplied illustrations plus the original vow, with no missing or orphaned runtime plate", () => {
    const files = readdirSync("src/assets/cards");
    expect(Object.keys(CARDS)).toHaveLength(201); expect(HERO_PLATES).toHaveLength(147);
    expect(new Set(HERO_PLATES.map(([id]) => id)).size).toBe(147);
    expect(Object.values(CARDS).filter(c => c.heroic)).toHaveLength(147);
    expect(files).toHaveLength(201);
    for (const card of Object.values(CARDS)) {
      expect(card.id, card.name).toBeTruthy(); expect(card.name).toBeTruthy(); expect(card.reference).toBeTruthy();
      expect(card.cost).toBeGreaterThanOrEqual(0); expect(card.attack).toBeGreaterThanOrEqual(0); expect(card.health).toBeGreaterThan(0);
      expect(card.costType === "free" ? card.cost === 0 : card.cost > 0).toBe(true);
      expect(files.some(file => file === `${card.id}.jpg` || file === `${card.id}.webp`), card.id).toBe(true);
      for (const sigil of card.sigils) expect(SIGILS[sigil], card.id).toBeDefined();
      expect(Number.isFinite(cardPower(card))).toBe(true);
      if (card.heroic) expect(statSync(`src/assets/foil-masks/${card.id}.png`).size).toBeGreaterThan(0);
    }
    expect(Object.keys(TOKENS)).toHaveLength(2);
    for (const c of Object.values(TOKENS)) expect(CARDS[c.artId!]).toBeDefined();
    expect(STARTER_DECK.every(c => CARDS[c.defId])).toBe(true); expect(OPENING_HAND.every(id => STARTER_DECK.some(c => c.defId === id))).toBe(true);
  });
  it("keeps every original JPG byte-identical, rather than quietly resizing or transcoding it", () => {
    expect(manifest.cards).toHaveLength(200); expect(manifest.enemies).toHaveLength(8);
    expect(manifest.cards.reduce((n: number, c: { bytes: number }) => n + c.bytes, 0)).toBe(92771043);
    for (const card of manifest.cards) {
      const data = readFileSync(`src/assets/cards/${card.id}.jpg`);
      expect(data.length).toBe(card.bytes);
      expect(createHash("sha256").update(data).digest("hex"), card.id).toBe(card.sha256);
      expect(Math.min(card.width, card.height)).toBeGreaterThanOrEqual(1024); expect(Math.max(card.width, card.height)).toBeGreaterThanOrEqual(1374);
    }
  });
  it("keeps heroic masks full-resolution and in a real alpha channel, not opaque grayscale", () => {
    for (const card of manifest.cards.filter((c: { mask?: string }) => c.mask)) {
      const data = readFileSync(`src/assets/${card.mask}`);
      expect(data.subarray(0,8).toString("hex"), card.id).toBe("89504e470d0a1a0a");
      expect(data.readUInt32BE(16), card.id).toBe(card.width); expect(data.readUInt32BE(20), card.id).toBe(card.height);
      expect([4,6], card.id).toContain(data[25]); // PNG grayscale+alpha or RGBA, never grayscale-only.
    }
  });
  it("has implemented rules for every printed sigil and valid telegraphed encounters", () => {
    const seen = new Set(Object.values(ALL_CARDS).flatMap(c => c.sigils));
    expect([...seen].sort()).toEqual(Object.keys(SIGILS).sort());
    for (const enemy of ENCOUNTERS) {
      expect(enemy.deck.length).toBeGreaterThan(0);
      expect(enemy.deck.every(id => CARDS[id])).toBe(true);
      expect(enemy.opening.every(c => c.lane >= 0 && c.lane < 4 && enemy.deck.includes(c.defId))).toBe(true);
      expect(new Set(enemy.opening.map(c => c.lane)).size).toBe(enemy.opening.length);
    }
  });
  it("rolls distinct rewards and fixed-rarity market offers from the seed, never tokens", () => {
    const a = mulberry32(71), b = mulberry32(71), seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const cards = rollRewards(a); expect(cards).toEqual(rollRewards(b)); expect(new Set(cards.map(c => c.id)).size).toBe(3);
      cards.forEach(c => { seen.add(c.id); expect(c.rarity).not.toBe("token"); });
      const market = rollMarket(a); expect(market).toEqual(rollMarket(b)); expect(market.map(id => CARDS[id].rarity)).toEqual(["common", "uncommon", "rare"]);
    }
    expect(seen.size).toBeGreaterThan(100);
  });
});
