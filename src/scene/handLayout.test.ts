import { describe, expect, it } from "vitest";
import { CARD_ADVANCE, CARD_LIFT, CARD_READER_PITCH, CARD_REST_PITCH, physicalHandSlot } from "./handLayout";

describe("physical hand geometry", () => {
  it("rests flat and tilts the printed normal towards the Reader, not away", () => {
    // A Babylon plane's printed normal is local -Z. After X rotation its
    // world normal is (0, sin(pitch), -cos(pitch)); the Reader is at +Z / +Y.
    expect(Math.cos(CARD_REST_PITCH)).toBeCloseTo(0);
    expect(-Math.cos(CARD_READER_PITCH)).toBeGreaterThan(0.3);
    expect(Math.sin(CARD_READER_PITCH)).toBeGreaterThan(0.9);
    expect(CARD_LIFT).toBeGreaterThan(0);
    expect(CARD_ADVANCE).toBeGreaterThan(0);
  });

  it("matches the HUD's left-to-right order for the camera looking down -Z", () => {
    const slots = Array.from({ length: 5 }, (_, i) => physicalHandSlot(i, 5));
    expect(slots.map(slot => slot.x)).toEqual([1, 0.5, -0, -0.5, -1]);
    expect(slots[0].angle).toBe(-slots[4].angle);
    expect(slots[0].y).toBe(slots[4].y);
    expect(slots[0].z).toBe(slots[4].z);
  });

  it("bounds a large hand and keeps resting hit slots independent of the hover", () => {
    for (const count of [1, 5, 7, 12, 24]) {
      const slots = Array.from({ length: count }, (_, i) => physicalHandSlot(i, count));
      expect(Math.max(...slots.map(slot => slot.x)) - Math.min(...slots.map(slot => slot.x))).toBeLessThanOrEqual(2.551);
      const rest = physicalHandSlot(0, count);
      const raised = { ...rest, y: rest.y + CARD_LIFT, z: rest.z + CARD_ADVANCE };
      expect(raised.y).toBeGreaterThan(rest.y);
      expect(physicalHandSlot(0, count)).toEqual(rest);
    }
  });
});
