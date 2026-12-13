import { describe, expect, it } from "vitest";
import { DELETE_PHRASE, phraseMatches } from "../src/modules/account/delete.service";

describe("the deletion phrase", () => {
  it("accepts the exact words", () => {
    expect(phraseMatches(DELETE_PHRASE)).toBe(true);
  });
  it("ignores capitals and extra spaces", () => {
    expect(phraseMatches("  Delete   MY account ")).toBe(true);
  });
  it("refuses anything else", () => {
    expect(phraseMatches("delete account")).toBe(false);
    expect(phraseMatches("")).toBe(false);
    expect(phraseMatches(undefined)).toBe(false);
    expect(phraseMatches(7)).toBe(false);
  });
});