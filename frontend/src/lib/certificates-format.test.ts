import { describe, expect, it } from "vitest";
import { formatIssued, VERIFY_CODE, verifyUrl } from "./certificates-format";

describe("certificate helpers", () => {
  it("writes the date in full, in UTC", () => {
    expect(formatIssued("2026-12-08T23:30:00.000Z")).toBe("8 December 2026");
  });
  it("builds the verification address without a doubled slash", () => {
    expect(verifyUrl("https://learn.example.org/", "abc")).toBe("https://learn.example.org/verify/abc");
  });
  it("accepts a real code and rejects anything else", () => {
    expect(VERIFY_CODE.test("A".repeat(32))).toBe(true);
    expect(VERIFY_CODE.test("short")).toBe(false);
    expect(VERIFY_CODE.test(`${"A".repeat(31)}/`)).toBe(false);
  });
});