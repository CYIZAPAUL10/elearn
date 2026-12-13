import { describe, expect, it } from "vitest";
import { cleanDisplayName } from "../src/modules/account/display-name";

describe("display names", () => {
  it("keeps ordinary names, including accents and hyphens", () => {
    expect(cleanDisplayName("Zo\u00EB Mukamana")).toBe("Zo\u00EB Mukamana");
    expect(cleanDisplayName("Jean-Paul O'Neil")).toBe("Jean-Paul O'Neil");
  });
  it("trims, collapses spaces and turns line breaks into spaces", () => {
    expect(cleanDisplayName("  Amina   Uwase \n")).toBe("Amina Uwase");
    expect(cleanDisplayName("Amina\nUwase")).toBe("Amina Uwase");
  });
  it("writes accents in one standard form", () => {
    expect(cleanDisplayName("Zoe\u0308")).toBe("Zo\u00EB");
  });
  it("refuses an empty or blank name", () => {
    expect(cleanDisplayName("")).toBeNull();
    expect(cleanDisplayName("   ")).toBeNull();
  });
  it("allows 80 characters and refuses 81, counting letters not bytes", () => {
    expect(cleanDisplayName("a".repeat(80))).not.toBeNull();
    expect(cleanDisplayName("a".repeat(81))).toBeNull();
    expect(cleanDisplayName("\u{1F600}".repeat(80))).not.toBeNull();
  });
  it("refuses control and text-direction characters", () => {
    expect(cleanDisplayName("a\u0000b")).toBeNull();
    expect(cleanDisplayName("a\u0007b")).toBeNull();
    expect(cleanDisplayName("a\u202Eb")).toBeNull();
  });
  it("refuses anything that is not text", () => {
    expect(cleanDisplayName(42)).toBeNull();
    expect(cleanDisplayName(null)).toBeNull();
    expect(cleanDisplayName(undefined)).toBeNull();
    expect(cleanDisplayName({})).toBeNull();
  });
});