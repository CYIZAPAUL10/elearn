import { describe, expect, it } from "vitest";
import { COMMANDS } from "./commands";
import { SHORTCUTS, toTiptapKey } from "./shortcuts";

// Handled by the page itself, or arriving with a dialog in Part 2
const ELSEWHERE = ["redo2", "save", "ribbon", "editor", "help", "link", "linebreak", "find"];

describe("ribbon commands and shortcuts", () => {
  it("have unique ids and readable labels", () => {
    const ids = COMMANDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of COMMANDS) expect(c.label.length, c.id).toBeGreaterThan(3);
  });

  it("only point at shortcuts that are on the list", () => {
    for (const c of COMMANDS) {
      if (c.shortcutId) expect(SHORTCUTS.map((s) => s.id), c.id).toContain(c.shortcutId);
    }
  });

  it("leave no shortcut without something that carries it out", () => {
    const covered = new Set([...COMMANDS.map((c) => c.shortcutId), ...ELSEWHERE]);
    for (const s of SHORTCUTS) expect(covered.has(s.id), s.id).toBe(true);
  });

  it("give every toggle a way to tell whether it is on", () => {
    for (const c of COMMANDS.filter((x) => x.toggle)) expect(c.active, c.id).toBeTypeOf("function");
  });

  it("offer no strikethrough", () => {
    for (const c of COMMANDS) expect(c.label.toLowerCase()).not.toContain("strike");
  });

  it("write keys the way Tiptap expects", () => {
    expect(toTiptapKey("Mod+Shift+L")).toBe("Mod-Shift-l");
    expect(toTiptapKey("Mod+]")).toBe("Mod-]");
    expect(toTiptapKey("Mod+Space")).toBe("Mod-Space");
    expect(toTiptapKey("Mod+Alt+2")).toBe("Mod-Alt-2");
  });
});