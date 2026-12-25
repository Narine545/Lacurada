export interface Preferences {
  grain: number;
  quality: "high" | "balanced";
  reducedMotion: boolean;
}

const KEY = "lacurada.print-preferences.v2";

export function normalizePreferences(value: unknown, prefersReducedMotion = false): Preferences {
  const input = typeof value === "object" && value !== null ? value as Partial<Preferences> : {};
  return {
    grain: typeof input.grain === "number" && Number.isFinite(input.grain) ? Math.max(0, Math.min(1, input.grain)) : 0.48,
    quality: input.quality === "balanced" ? "balanced" : "high",
    reducedMotion: typeof input.reducedMotion === "boolean" ? input.reducedMotion : prefersReducedMotion,
  };
}

export function readPreferences(): Preferences {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  try { return normalizePreferences(JSON.parse(localStorage.getItem(KEY) ?? "null"), reduced); }
  catch { return normalizePreferences(null, reduced); }
}

export function savePreferences(prefs: Preferences): void {
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); }
  catch { /* The scene remains usable in private / storage-restricted browsing. */ }
  document.documentElement.classList.toggle("reduced-motion", prefs.reducedMotion);
  document.documentElement.style.setProperty("--print-grain", String(prefs.grain * 0.065));
  window.dispatchEvent(new CustomEvent<Preferences>("lacurada:preferences", { detail: prefs }));
}
