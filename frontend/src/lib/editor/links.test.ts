import { describe, expect, it } from "vitest";
import { checkLinkText, normaliseAddress } from "./links";
import { detectPlatform } from "./shortcuts";

describe("link text", () => {
  it("blocks empty text and bare addresses", () => {
    expect(checkLinkText("   ")).toBe("empty");
    for (const t of ["https://example.org", "http://a.b/c", "www.example.org", "mailto:a@b.org"]) {
      expect(checkLinkText(t), t).toBe("bare_address");
    }
  });
  it("flags vague text as advice", () => {
    for (const t of ["here", "Click here", "read more.", "link"]) expect(checkLinkText(t), t).toBe("generic");
  });
  it("accepts descriptive text, even if it contains an address word", () => {
    expect(checkLinkText("Course timetable")).toBe("ok");
    expect(checkLinkText("Visit https://example.org today")).toBe("ok");
  });
});

describe("link addresses", () => {
  it("accepts http, https and mailto", () => {
    expect(normaliseAddress("https://example.org")).toEqual({ href: "https://example.org/" });
    expect(normaliseAddress(" http://example.org/a ")).toEqual({ href: "http://example.org/a" });
    expect(normaliseAddress("mailto:a@example.org")).toEqual({ href: "mailto:a@example.org" });
  });
  it("explains what to fix", () => {
    expect(normaliseAddress("")).toHaveProperty("error");
    expect(normaliseAddress("example.org")).toMatchObject({ error: expect.stringContaining("https://") });
    expect(normaliseAddress("a@example.org")).toMatchObject({ error: expect.stringContaining("mailto:") });
  });
  it("refuses unsafe schemes", () => {
    for (const v of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "//evil.example"]) {
      expect(normaliseAddress(v), v).toHaveProperty("error");
    }
  });
});

describe("platform", () => {
  it("recognises Apple devices, and treats everything else as Windows", () => {
    expect(detectPlatform("MacIntel")).toBe("mac");
    expect(detectPlatform("iPhone")).toBe("mac");
    expect(detectPlatform("Win32")).toBe("windows");
    expect(detectPlatform("Linux x86_64")).toBe("windows");
    expect(detectPlatform(undefined)).toBe("windows");
  });
});