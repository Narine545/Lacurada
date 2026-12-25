import { describe, expect, it } from "vitest";
import { BAYER_4, bayerThreshold } from "./PrintPostProcess";

describe("ordered print dithering", () => {
  it("contains every 4×4 threshold exactly once with an unbiased mean", () => {
    expect([...BAYER_4].sort((a, b) => a - b)).toEqual(Array.from({ length: 16 }, (_, i) => i));
    const values = Array.from({ length: 16 }, (_, i) => bayerThreshold(i % 4, Math.floor(i / 4)));
    expect(values.reduce((sum, value) => sum + value, 0) / values.length).toBe(0.5);
    expect(Math.min(...values)).toBeGreaterThan(0);
    expect(Math.max(...values)).toBeLessThan(1);
  });
  it("tiles continuously across positive and negative pixel coordinates", () => {
    for (let y = -8; y < 8; y++) for (let x = -8; x < 8; x++) {
      expect(bayerThreshold(x, y)).toBe(bayerThreshold(x + 4, y + 4));
    }
  });
});
