import { describe, expect, it } from "vitest";
import { outcomeBlocks } from "./outcome";
describe("outcomeBlocks", () => {
  it("turns bullets inside one long line into a list after the introduction", () => {
    expect(outcomeBlocks("You will be able to: \u2022 Explain what RATA is. \u2022 Name two devices.")).toEqual([
      { kind: "text", text: "You will be able to:" },
      { kind: "list", items: ["Explain what RATA is.", "Name two devices."] },
    ]);
  });
  it("accepts one point per line with a bullet, a dash or a star", () => {
    expect(outcomeBlocks("\u2022 One\r\n- Two\n* Three")).toEqual([{ kind: "list", items: ["One", "Two", "Three"] }]);
  });
  it("leaves ordinary sentences alone, dashes included", () => {
    const text = "Use a screen reader - and a keyboard - to read co-designed lessons.";
    expect(outcomeBlocks(text)).toEqual([{ kind: "text", text }]);
  });
  it("ignores empty lines and empty bullets", () => {
    expect(outcomeBlocks("\n\u2022\n\u2022 One\n\n")).toEqual([{ kind: "list", items: ["One"] }]);
  });
});