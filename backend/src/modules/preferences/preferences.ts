import { z } from "zod";

// Keep these lists identical to frontend/src/lib/prefs.ts. A test on each side pins them.
export const PREF_OPTIONS = {
  fontFamily: ["system", "dyslexia"],
  textScale: [100, 110, 125, 150, 175, 200],
  lineSpacing: ["normal", "relaxed", "loose"],
  letterSpacing: ["normal", "wide", "wider"],
  readingWidth: ["narrow", "medium", "wide"],
  theme: ["system", "light", "dark", "high-contrast"],
  reduceMotion: ["system", "reduce"],
} as const;

export const prefsSchema = z.object({
  fontFamily: z.enum(PREF_OPTIONS.fontFamily),
  textScale: z
    .number()
    .refine((n) => (PREF_OPTIONS.textScale as readonly number[]).includes(n), "Choose one of the listed sizes."),
  lineSpacing: z.enum(PREF_OPTIONS.lineSpacing),
  letterSpacing: z.enum(PREF_OPTIONS.letterSpacing),
  readingWidth: z.enum(PREF_OPTIONS.readingWidth),
  theme: z.enum(PREF_OPTIONS.theme),
  reduceMotion: z.enum(PREF_OPTIONS.reduceMotion),
  underlineLinks: z.boolean(),
});
export type Prefs = z.infer<typeof prefsSchema>;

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

// A damaged row becomes the defaults instead of breaking every page for that person.
export function rowToPrefs(row: Record<string, unknown>): Prefs {
  const parsed = prefsSchema.safeParse({
    fontFamily: row.fontFamily,
    textScale: row.textScale,
    lineSpacing: row.lineSpacing,
    letterSpacing: row.letterSpacing,
    readingWidth: row.readingWidth,
    theme: row.theme,
    reduceMotion: row.reduceMotion,
    underlineLinks: row.underlineLinks,
  });
  return parsed.success ? parsed.data : DEFAULT_PREFS;
}