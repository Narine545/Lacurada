export interface Preferences {
  cardSpeed: number;
  quality: "high" | "balanced";
  reducedMotion: boolean;
}

const KEY = "lacurada.print-preferences.v2";

export function normalizePreferences(value: unknown, prefersReducedMotion = false): Preferences {
  const input = typeof value === "object" && value !== null ? value as Partial<Preferences> : {};
  return {
    cardSpeed: typeof input.cardSpeed === "number" && Number.isFinite(input.cardSpeed) ? Math.max(.5, Math.min(2, input.cardSpeed)) : 1,
    quality: input.quality === "balanced" ? "balanced" : "high",
    reducedMotion: typeof input.reducedMotion === "boolean" ? input.reducedMotion : prefersReducedMotion,
  };
}

export function readPreferences(): Preferences {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  try { return normalizePreferences(JSON.parse(localStorage.getItem(KEY) ?? "null"), reduced); }
  catch { return normalizePreferences(null, reduced); }
}

export function savePreferences(value: Preferences): void {
  const prefs=normalizePreferences(value);
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); }
  catch { /* The scene remains usable in private / storage-restricted browsing. */ }
  document.documentElement.classList.toggle("reduced-motion", prefs.reducedMotion);
  window.dispatchEvent(new CustomEvent<Preferences>("lacurada:preferences", { detail: prefs }));
}
