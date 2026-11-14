import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { DEFAULT_PREFS, PREF_OPTIONS, prefsSchema, rowToPrefs } from "../src/modules/preferences/preferences";

describe("display preference definitions", () => {
  it("match the options the frontend offers", () => {
    expect(PREF_OPTIONS).toEqual({
      fontFamily: ["system", "dyslexia"],
      textScale: [100, 110, 125, 150, 175, 200],
      lineSpacing: ["normal", "relaxed", "loose"],
      letterSpacing: ["normal", "wide", "wider"],
      readingWidth: ["narrow", "medium", "wide"],
      theme: ["system", "light", "dark", "high-contrast"],
      reduceMotion: ["system", "reduce"],
    });
  });

  it("accept the defaults and every single option value", () => {
    expect(prefsSchema.safeParse(DEFAULT_PREFS).success).toBe(true);
    for (const [key, values] of Object.entries(PREF_OPTIONS)) {
      for (const value of values) {
        expect(prefsSchema.safeParse({ ...DEFAULT_PREFS, [key]: value }).success, `${key}=${value}`).toBe(true);
      }
    }
    expect(prefsSchema.safeParse({ ...DEFAULT_PREFS, underlineLinks: true }).success).toBe(true);
  });

  it("refuse unknown values, wrong types and missing fields", () => {
    const bad: unknown[] = [
      { ...DEFAULT_PREFS, theme: "neon" },
      { ...DEFAULT_PREFS, textScale: 120 },
      { ...DEFAULT_PREFS, textScale: "150" },
      { ...DEFAULT_PREFS, underlineLinks: "yes" },
      { ...DEFAULT_PREFS, fontFamily: "comic-sans" },
      { theme: "dark" },
      {},
      [],
      null,
      undefined,
    ];
    for (const b of bad) expect(prefsSchema.safeParse(b).success, JSON.stringify(b)).toBe(false);
  });

  it("turns damaged database rows back into the defaults", () => {
    expect(rowToPrefs({ ...DEFAULT_PREFS, theme: "nope" })).toEqual(DEFAULT_PREFS);
    expect(rowToPrefs({})).toEqual(DEFAULT_PREFS);
    expect(rowToPrefs({ ...DEFAULT_PREFS, theme: "dark", textScale: 150 })).toEqual({
      ...DEFAULT_PREFS, theme: "dark", textScale: 150,
    });
  });
});

describe("preference routes", () => {
  const origin = { origin: env.WEB_ORIGIN };

  it("require sign-in", async () => {
    const app = buildApp();
    expect((await app.inject({ method: "GET", url: "/api/me/preferences" })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/api/me/preferences", headers: origin, payload: DEFAULT_PREFS })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/api/me/preferences/reset", headers: origin })).statusCode).toBe(401);
    await app.close();
  });

  it("refuse another origin", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/me/preferences",
      headers: { origin: "https://evil.example" },
      payload: DEFAULT_PREFS,
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });
});