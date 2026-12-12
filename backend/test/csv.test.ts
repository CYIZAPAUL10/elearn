import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "../src/modules/reports/csv";

describe("csv cells", () => {
  it("leaves plain text alone and writes blanks for missing values", () => {
    expect(csvCell("Amina Uwase")).toBe("Amina Uwase");
    expect(csvCell("O'Brien")).toBe("O'Brien");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });
  it("quotes cells with commas, quotes or line breaks, and doubles the quotes", () => {
    expect(csvCell("Smith, Jo")).toBe('"Smith, Jo"');
    expect(csvCell('He said "hi"')).toBe('"He said ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
  });
  it("makes text that starts like a formula safe", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("\tx")).toBe("'\tx");
  });
  it("still quotes a formula that contains commas or quotes", () => {
    expect(csvCell('=HYPERLINK("a","b")')).toBe('"\'=HYPERLINK(""a"",""b"")"');
  });
  it("writes numbers as they are, including negative ones", () => {
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(0)).toBe("0");
  });
  it("starts with a byte order mark and uses CRLF line ends", () => {
    const out = toCsv(["Name", "Score"], [["Amina", 90], ["=cmd", null]]);
    expect(out.startsWith("\uFEFFName,Score\r\n")).toBe(true);
    expect(out).toBe("\uFEFFName,Score\r\nAmina,90\r\n'=cmd,\r\n");
  });
});