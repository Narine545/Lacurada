import { describe, expect, it } from "vitest";
import { normalizePreferences } from "./preferences";

describe("print preferences", () => {
  it("uses safe defaults for missing or corrupt stored preferences", () => {
    for (const value of [null, undefined, "broken", 42, [], { grain: NaN }, { grain: Infinity }]) {
      expect(normalizePreferences(value)).toEqual({ grain: 0.48, quality: "high", reducedMotion: false });
    }
  });
  it("clamps numeric input and validates the quality enum", () => {
    expect(normalizePreferences({ grain: -3, quality: "ultra" })).toEqual({ grain: 0, quality: "high", reducedMotion: false });
    expect(normalizePreferences({ grain: 2, quality: "balanced", reducedMotion: true })).toEqual({ grain: 1, quality: "balanced", reducedMotion: true });
  });
  it("respects system motion preferences unless explicitly overridden", () => {
    expect(normalizePreferences({}, true).reducedMotion).toBe(true);
    expect(normalizePreferences({ reducedMotion: false }, true).reducedMotion).toBe(false);
  });
});
