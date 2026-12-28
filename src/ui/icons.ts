export type IconName = "sound" | "muted" | "book" | "settings" | "arrow" | "eye" | "sword" | "shield" | "ember" | "cross" | "restart" | "skull" | "chevron" | "moon" | "blood" | "bone" | "scales" | "heart" | "bell";

const paths: Record<IconName, string> = {
  blood: '<path d="M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z"/><path d="M8 15c0 2 1 3 3 3"/>',
  bone: '<path d="M7 4a3 3 0 1 0-4 4 3 3 0 0 0 4 4l5 5a3 3 0 1 0 4 4 3 3 0 1 0 4-4 3 3 0 1 0-4-4l-5-5a3 3 0 1 0-4-4Z"/>',
  scales: '<path d="M12 3v18M4 21h16M3 7l9-3 9 3M5 7l-4 8h8L5 7Zm14 0-4 8h8l-4-8Z"/><path d="M1 15c1 4 7 4 8 0m6 0c1 4 7 4 8 0"/>',
  heart: '<path d="M12 21S2 15 2 8a5 5 0 0 1 10-1A5 5 0 0 1 22 8c0 7-10 13-10 13Z"/>',
  bell: '<path d="M4 18h16l-2-4V9a6 6 0 0 0-12 0v5l-2 4Zm5 3h6M12 1v2"/>',

  sound: '<path d="M11 4 6 8H3v8h3l5 4V4Z"/><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="M11 4 6 8H3v8h3l5 4V4Z"/><path d="m16 9 6 6m0-6-6 6"/>',
  book: '<path d="M12 6C9 3 5 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-3-1-7-1-10 2Zm0 0v15"/><path d="M5 8h3m-3 4h3m8-4h3m-3 4h3"/>',
  settings: '<path d="M5 3v5m0 4v9M12 3v11m0 4v3m7-18v3m0 4v11M2 8h6m1 8h6m1-8h6"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  eye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z"/><circle cx="12" cy="12" r="3"/>',
  sword: '<path d="m5 19 3-3m-5 1 4 4m0-6 2 2L21 5V2h-3L6 14l2 2m6-6 4 4m-1-7 2 2"/>',
  shield: '<path d="M12 2 3 5v7c0 5 9 10 9 10s9-5 9-10V5l-9-3Z"/><path d="M12 6v12M7 10h10"/>',
  ember: '<path d="M12 2s2 5-2 8c-2-2-2-4-2-4s-5 5-5 9a9 9 0 0 0 18 0c0-4-4-7-4-7s1 5-2 6c2-6-3-12-3-12Z"/><path d="M12 14s-3 3-3 5a3 3 0 0 0 6 0c0-2-3-5-3-5Z"/>',
  cross: '<path d="m5 5 14 14M19 5 5 19"/>',
  restart: '<path d="M4 10a8 8 0 1 1 1 8M4 3v7h7"/>',
  skull: '<path d="M6 15c-3-1-4-4-3-7a9 9 0 0 1 18 0c1 3 0 6-3 7v5H6v-5Z"/><path d="M9 20v-4m6 4v-4m-4-3 1-2 1 2"/><circle cx="7.5" cy="9" r="1.5"/><circle cx="16.5" cy="9" r="1.5"/>',
  chevron: '<path d="m8 4 8 8-8 8"/>',
  moon: '<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>',
};

export function icon(name: IconName, className = ""): string {
  return `<svg class="icon ${className}" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}

/** An original, deliberately imperfect printer's ornament, not an icon-font glyph. */
export const seal = `<svg class="reader-seal" viewBox="0 0 80 90" fill="none" aria-hidden="true"><path d="M40 3v13m-6-7h12M18 20l8 9m36-9-8 9M5 47h15m40 0h15M18 72l10-11m34 11L52 61M40 71v16" stroke="currentColor" stroke-width="1"/><circle cx="40" cy="46" r="24" stroke="currentColor"/><circle cx="40" cy="46" r="20" stroke="currentColor" stroke-dasharray="1 5"/><path d="m40 26 17 30H23l17-30Z" stroke="currentColor"/><path d="M29 46s5-6 11-6 11 6 11 6-5 6-11 6-11-6-11-6Z" stroke="currentColor"/><path d="m40 40 3 6-3 6-3-6 3-6Z" fill="currentColor"/></svg>`;
