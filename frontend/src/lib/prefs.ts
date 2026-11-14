// Display preferences. Shared by the server (which applies them before the page
// is sent) and the settings form (which previews them), so no server-only code
// here. The lists must stay identical to the backend's
// backend/src/modules/preferences/preferences.ts. A test on each side pins them.

export const PREF_OPTIONS = {
  fontFamily: ["system", "dyslexia"],
  textScale: [100, 110, 125, 150, 175, 200],
  lineSpacing: ["normal", "relaxed", "loose"],
  letterSpacing: ["normal", "wide", "wider"],
  readingWidth: ["narrow", "medium", "wide"],
  theme: ["system", "light", "dark", "high-contrast"],
  reduceMotion: ["system", "reduce"],
} as const;

export type Prefs = {
  fontFamily: (typeof PREF_OPTIONS.fontFamily)[number];
  textScale: (typeof PREF_OPTIONS.textScale)[number];
  lineSpacing: (typeof PREF_OPTIONS.lineSpacing)[number];
  letterSpacing: (typeof PREF_OPTIONS.letterSpacing)[number];
  readingWidth: (typeof PREF_OPTIONS.readingWidth)[number];
  theme: (typeof PREF_OPTIONS.theme)[number];
  reduceMotion: (typeof PREF_OPTIONS.reduceMotion)[number];
  underlineLinks: boolean;
};

export const DEFAULT_PREFS: Prefs = {
  fontFamily: "system",
  textScale: 100,
  lineSpacing: "normal",
  letterSpacing: "normal",
  readingWidth: "medium",
  theme: "system",
  reduceMotion: "system",
  underlineLinks: false,
};

export const PREFS_COOKIE = "prefs";

function pick<T extends string | number>(allowed: readonly T[], value: unknown, fallback: T): T {
  return (allowed as readonly unknown[]).includes(value) ? (value as T) : fallback;
}

function toRecord(source: unknown): Record<string, unknown> {
  if (typeof source === "string") {
    // No prototype, so a key called __proto__ is just a key.
    const out: Record<string, unknown> = Object.create(null);
    for (const [k, v] of new URLSearchParams(source)) out[k] = v;
    return out;
  }
  if (typeof source === "object" && source !== null && !Array.isArray(source)) {
    return source as Record<string, unknown>;
  }
  return {};
}

// Accepts a cookie string, a form's values or an object. Anything that is not
// on the allowed lists becomes the default, so a tampered cookie is harmless.
export function parsePrefs(source: unknown): Prefs {
  const o = toRecord(source);
  const on = o.underlineLinks;
  return {
    fontFamily: pick(PREF_OPTIONS.fontFamily, o.fontFamily, DEFAULT_PREFS.fontFamily),
    textScale: pick(PREF_OPTIONS.textScale, Number(o.textScale), DEFAULT_PREFS.textScale),
    lineSpacing: pick(PREF_OPTIONS.lineSpacing, o.lineSpacing, DEFAULT_PREFS.lineSpacing),
    letterSpacing: pick(PREF_OPTIONS.letterSpacing, o.letterSpacing, DEFAULT_PREFS.letterSpacing),
    readingWidth: pick(PREF_OPTIONS.readingWidth, o.readingWidth, DEFAULT_PREFS.readingWidth),
    theme: pick(PREF_OPTIONS.theme, o.theme, DEFAULT_PREFS.theme),
    reduceMotion: pick(PREF_OPTIONS.reduceMotion, o.reduceMotion, DEFAULT_PREFS.reduceMotion),
    underlineLinks: on === true || on === "true" || on === "on",
  };
}

export function serializePrefs(p: Prefs): string {
  return new URLSearchParams({
    fontFamily: p.fontFamily,
    textScale: String(p.textScale),
    lineSpacing: p.lineSpacing,
    letterSpacing: p.letterSpacing,
    readingWidth: p.readingWidth,
    theme: p.theme,
    reduceMotion: p.reduceMotion,
    underlineLinks: String(p.underlineLinks),
  }).toString();
}

// What goes on the html element. Attributes and classes only, never inline styles.
export function prefsToAttributes(p: Prefs): Record<`data-${string}`, string> {
  return {
    "data-theme": p.theme,
    "data-font": p.fontFamily,
    "data-text-scale": String(p.textScale),
    "data-line": p.lineSpacing,
    "data-letter": p.letterSpacing,
    "data-width": p.readingWidth,
    "data-motion": p.reduceMotion,
    "data-underline": String(p.underlineLinks),
  };
}