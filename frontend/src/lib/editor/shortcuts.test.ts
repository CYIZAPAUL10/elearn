import { describe, expect, it } from "vitest";
import {
  GROUP_ORDER,
  NOT_AVAILABLE,
  SHORTCUTS,
  TYPING_RULES,
  UNDO_AUTOMATIC_FORMATTING,
  describeShortcut,
  formatKeys,
  parseKeys,
  shortcutsByGroup,
} from "./shortcuts";

const normalise = (keys: string) => {
  const { modifiers, key } = parseKeys(keys);
  return [...modifiers].sort().join("+") + "+" + key.toUpperCase();
};

// Combinations that browsers keep for themselves, and cannot be used by a page.
const RESERVED = [
  "Mod+W", "Mod+T", "Mod+N", "Mod+Shift+N", "Mod+Shift+T", "Mod+Shift+W", "Mod+Tab", "Alt+F4",
  "Mod+Shift+Delete",
].map(normalise);

describe("the shortcut list", () => {
  it("gives every shortcut a unique id and a unique key combination", () => {
    const ids = SHORTCUTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const combos = SHORTCUTS.map((s) => normalise(s.keys));
    expect(new Set(combos).size).toBe(combos.length);
  });

  it("only uses modifiers we can name, and always has a key", () => {
    for (const s of SHORTCUTS) {
      const { modifiers, key } = parseKeys(s.keys);
      expect(key.length, s.id).toBeGreaterThan(0);
      for (const m of modifiers) expect(["Mod", "Alt", "Shift"], `${s.id}: ${m}`).toContain(m);
    }
  });

  it("never takes a combination that browsers reserve", () => {
    for (const s of SHORTCUTS) expect(RESERVED, s.id).not.toContain(normalise(s.keys));
  });

  it("never uses Tab, so keyboard focus can always leave the editor", () => {
    for (const s of SHORTCUTS) expect(parseKeys(s.keys).key.toLowerCase(), s.id).not.toBe("tab");
  });

  it("never uses the Insert key, which screen readers use", () => {
    for (const s of SHORTCUTS) expect(s.keys.toLowerCase(), s.id).not.toContain("insert");
  });

  it("has no shortcut for strikethrough", () => {
    for (const s of SHORTCUTS) expect(s.action.toLowerCase()).not.toContain("strike");
  });

  it("describes every action in words", () => {
    for (const s of SHORTCUTS) expect(s.action.length, s.id).toBeGreaterThan(3);
  });

  it("is grouped in a fixed order, and every group has shortcuts", () => {
    const groups = shortcutsByGroup();
    expect(groups.map((g) => g.group)).toEqual([...GROUP_ORDER]);
    for (const g of groups) expect(g.shortcuts.length, g.group).toBeGreaterThan(0);
    expect(groups.flatMap((g) => g.shortcuts)).toHaveLength(SHORTCUTS.length);
  });
});

describe("showing shortcuts", () => {
  it("writes keys as words for Windows", () => {
    expect(formatKeys("Mod+Alt+2", "windows")).toBe("Ctrl+Alt+2");
    expect(formatKeys("Mod+Shift+8", "windows")).toBe("Ctrl+Shift+8");
    expect(formatKeys("Alt+F10", "windows")).toBe("Alt+F10");
    expect(formatKeys("Esc", "windows")).toBe("Esc");
  });

  it("writes keys as words for a Mac", () => {
    expect(formatKeys("Mod+Alt+2", "mac")).toBe("Command+Option+2");
    expect(formatKeys("Alt+F10", "mac")).toBe("Option+F10");
    expect(formatKeys("Mod+/", "mac")).toBe("Command+/");
  });

  it("describes a shortcut with its action first", () => {
    const bold = SHORTCUTS.find((s) => s.id === "bold")!;
    expect(describeShortcut(bold, "windows")).toBe("Bold: Ctrl+B");
  });
});

describe("typing shortcuts", () => {
  it("are all described, and none create content the lesson format does not have", () => {
    expect(TYPING_RULES.length).toBeGreaterThan(5);
    for (const r of TYPING_RULES) {
      expect(r.typed.length, r.id).toBeGreaterThan(0);
      expect(r.result.length, r.id).toBeGreaterThan(0);
      expect(r.typed, r.id).not.toContain("~~");
      expect(r.typed, r.id).not.toContain("```");
      expect(r.typed, r.id).not.toContain("---");
      expect(r.result.toLowerCase(), r.id).not.toContain("strike");
    }
    const ids = TYPING_RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("do not offer Heading 1", () => {
    for (const r of TYPING_RULES) expect(r.result).not.toBe("Heading 1");
  });

  it("tell people how to undo an automatic change, and what is not available", () => {
    expect(UNDO_AUTOMATIC_FORMATTING).toContain("Backspace");
    expect(NOT_AVAILABLE.join(" ")).toContain("Strikethrough");
  });
});