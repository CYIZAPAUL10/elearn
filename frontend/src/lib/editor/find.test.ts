import { describe, expect, it } from "vitest";
import { findAll, mapRange, nextIndex, type DocRange } from "./find";

describe("finding text", () => {
  it("ignores case unless asked, and finds nothing for an empty search", () => {
    expect(findAll("Apple apple", "apple", false)).toHaveLength(2);
    expect(findAll("Apple apple", "apple", true)).toEqual([{ start: 6, end: 11 }]);
    expect(findAll("abc", "", false)).toEqual([]);
  });
  it("treats special characters as plain text", () => {
    expect(findAll("a.b a*b axb", "a.b", false)).toEqual([{ start: 0, end: 3 }]);
    expect(findAll("1+1=2 (ok)", "(ok)", false)).toHaveLength(1);
    expect(findAll("x$y", "$", false)).toHaveLength(1);
  });
  it("does not overlap matches", () => {
    expect(findAll("aaa", "aa", false)).toHaveLength(1);
  });
});

describe("mapping to the document", () => {
  // "Hello " (positions 1 to 7) then "world" in bold (positions 7 to 12)
  const segs = [
    { textStart: 0, docPos: 1, length: 6 },
    { textStart: 6, docPos: 7, length: 5 },
  ];
  it("maps inside one piece and across two", () => {
    expect(mapRange(segs, { start: 0, end: 5 })).toEqual({ from: 1, to: 6 });
    expect(mapRange(segs, { start: 4, end: 8 })).toEqual({ from: 5, to: 9 });
  });
  it("refuses ranges outside the text", () => {
    expect(mapRange(segs, { start: 20, end: 22 })).toBeNull();
    expect(mapRange(segs, { start: 3, end: 3 })).toBeNull();
  });
});

describe("moving between matches", () => {
  const m: DocRange[] = [{ from: 5, to: 8 }, { from: 20, to: 23 }, { from: 40, to: 43 }];
  it("goes forward past the selected match, and wraps", () => {
    expect(nextIndex(m, 0, 0, "next")).toBe(0);
    expect(nextIndex(m, 5, 8, "next")).toBe(1);
    expect(nextIndex(m, 40, 43, "next")).toBe(0);
  });
  it("goes back before the selected match, and wraps", () => {
    expect(nextIndex(m, 20, 23, "prev")).toBe(0);
    expect(nextIndex(m, 5, 8, "prev")).toBe(2);
    expect(nextIndex(m, 50, 50, "prev")).toBe(2);
  });
  it("says -1 when there is nothing", () => {
    expect(nextIndex([], 0, 0, "next")).toBe(-1);
  });
});