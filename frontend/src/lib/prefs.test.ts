import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, PREF_OPTIONS, parsePrefs, prefsToAttributes, serializePrefs, type Prefs } from "./prefs";

const css = ["tokens.css", "prefs.css"]
  .map((f) => readFileSync(fileURLToPath(new URL(`../styles/${f}`, import.meta.url)), "utf8"))
  .join("\n");

const ATTR: Record<keyof Prefs, string> = {
  theme: "data-theme",
  fontFamily: "data-font",
  textScale: "data-text-scale",
  lineSpacing: "data-line",
  letterSpacing: "data-letter",
  readingWidth: "data-width",
  reduceMotion: "data-motion",
  underlineLinks: "data-underline",
};

describe("display preference definitions", () => {
  it("match the options the backend accepts", () => {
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

  it("have a style rule for every choice that changes something", () => {
    const all: [keyof Prefs, readonly (string | number | boolean)[]][] = [
      ...(Object.entries(PREF_OPTIONS) as [keyof Prefs, readonly (string | number)[]][]),
      ["underlineLinks", [true]],
    ];
    for (const [key, values] of all) {
      for (const value of values) {
        const needsRule = key === "theme" || String(value) !== String(DEFAULT_PREFS[key]);
        if (!needsRule) continue;
        expect(css, `${ATTR[key]}="${value}"`).toContain(`[${ATTR[key]}="${value}"]`);
      }
    }
  });
});

describe("parsing display preferences", () => {
  it("gives the defaults for anything that is not a preferences object or string", () => {
    for (const input of [null, undefined, 5, [], {}, "", "garbage"]) {
      expect(parsePrefs(input), JSON.stringify(input)).toEqual(DEFAULT_PREFS);
    }
  });

  it("round-trips every single choice", () => {
    for (const [key, values] of Object.entries(PREF_OPTIONS)) {
      for (const value of values) {
        const prefs = { ...DEFAULT_PREFS, [key]: value } as Prefs;
        expect(parsePrefs(serializePrefs(prefs))).toEqual(prefs);
      }
    }
    const links = { ...DEFAULT_PREFS, underlineLinks: true };
    expect(parsePrefs(serializePrefs(links))).toEqual(links);
  });

  it("replaces each invalid value with its default and keeps the valid ones", () => {
    const out = parsePrefs({ theme: "neon", textScale: "9999", fontFamily: "dyslexia", lineSpacing: "x" });
    expect(out).toEqual({ ...DEFAULT_PREFS, fontFamily: "dyslexia" });
  });

  it("accepts form values: text sizes as strings, and a checked box", () => {
    const out = parsePrefs({ textScale: "150", underlineLinks: "on", theme: "dark" });
    expect(out).toEqual({ ...DEFAULT_PREFS, textScale: 150, theme: "dark", underlineLinks: true });
  });

  it("is not fooled by hostile cookie values", () => {
    for (const raw of [
      'theme="><script>alert(1)</script>&textScale=9999',
      "__proto__=x&theme=dark",
      "theme=dark&theme=light",
      "theme[]=dark",
    ]) {
      const out = parsePrefs(raw);
      const attrs = Object.values(prefsToAttributes(out)).join(" ");
      expect(attrs, raw).not.toMatch(/[<>"']/);
    }
    expect(parsePrefs("__proto__=x&theme=dark").theme).toBe("dark");
    expect(parsePrefs('theme="><script>&textScale=9999')).toEqual(DEFAULT_PREFS);
  });

  it("turns choices into data attributes", () => {
    expect(prefsToAttributes({ ...DEFAULT_PREFS, theme: "dark", textScale: 150, underlineLinks: true })).toEqual({
      "data-theme": "dark",
      "data-font": "system",
      "data-text-scale": "150",
      "data-line": "normal",
      "data-letter": "normal",
      "data-width": "medium",
      "data-motion": "system",
      "data-underline": "true",
    });
  });
});