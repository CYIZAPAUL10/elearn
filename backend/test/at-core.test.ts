import { describe, expect, it } from "vitest";
import { aggregate } from "../src/modules/at/aggregate";
import { decrypt, encrypt, parseKey, type AtKey } from "../src/modules/at/crypto";
import { cleanSelection } from "../src/modules/at/options";

const k1: AtKey = { id: "k1", bytes: Buffer.alloc(32, 7) };
const k2: AtKey = { id: "k2", bytes: Buffer.alloc(32, 3) };
const wrong: AtKey = { id: "k1", bytes: Buffer.alloc(32, 9) };

describe("AT encryption", () => {
  it("round-trips, hides the content and never repeats itself", () => {
    const a = encrypt('["screen_reader"]', k1, "user-1");
    expect(a).not.toContain("screen_reader");
    expect(decrypt(a, [k1], "user-1")).toBe('["screen_reader"]');
    expect(encrypt('["screen_reader"]', k1, "user-1")).not.toBe(a);
  });
  it("refuses data moved to another person", () => {
    const a = encrypt("x", k1, "user-1");
    expect(() => decrypt(a, [k1], "user-2")).toThrow();
  });
  it("refuses the wrong key", () => {
    expect(() => decrypt(encrypt("x", k1, "u"), [wrong], "u")).toThrow();
  });
  it("refuses data that was changed", () => {
    const parts = encrypt("x", k1, "u").split(".");
    parts[3] = Buffer.alloc(16).toString("base64url");
    expect(() => decrypt(parts.join("."), [k1], "u")).toThrow();
  });
  it("picks the key by its label and fails for an unknown label", () => {
    const a = encrypt("x", k1, "u");
    expect(decrypt(a, [k2, k1], "u")).toBe("x");
    expect(() => decrypt(a, [k2], "u")).toThrow();
  });
  it("accepts only a 32 byte key", () => {
    expect(parseKey(Buffer.alloc(32, 1).toString("base64")).length).toBe(32);
    expect(() => parseKey("abc")).toThrow();
  });
  it("refuses a key label that could break the format", () => {
    expect(() => encrypt("x", { id: "a.b", bytes: k1.bytes }, "u")).toThrow();
  });
});

describe("AT choices", () => {
  it("keeps valid choices once each, in a fixed order", () => {
    expect(cleanSelection(["captions", "screen_reader", "screen_reader"])).toEqual(["screen_reader", "captions"]);
    expect(cleanSelection(["none"])).toEqual(["none"]);
  });
  it("does not mix 'none' with other choices", () => {
    expect(cleanSelection(["none", "captions"])).toBeNull();
  });
  it("rejects empty, unknown and non-list input", () => {
    expect(cleanSelection([])).toBeNull();
    expect(cleanSelection(["bogus", "captions"])).toBeNull();
    expect(cleanSelection("captions")).toBeNull();
    expect(cleanSelection(undefined)).toBeNull();
  });
});

describe("AT totals", () => {
  const many = (n: number, s: string[]) => Array.from({ length: n }, () => s);
  it("hides every figure, including the total, below 10 people", () => {
    const r = aggregate(many(9, ["screen_reader"]));
    expect(r.total).toBeNull();
    expect(r.options.every((o) => o.count === null)).toBe(true);
  });
  it("hides each small group but shows the large ones", () => {
    const r = aggregate([...many(11, ["screen_reader"]), ["voice_control"]]);
    expect(r.total).toBe(12);
    expect(r.options.find((o) => o.id === "screen_reader")?.count).toBe(11);
    expect(r.options.find((o) => o.id === "voice_control")?.count).toBeNull();
    expect(r.options.find((o) => o.id === "switch_access")?.count).toBeNull();
  });
  it("lists every choice, in order, even when nobody chose it", () => {
    const r = aggregate(many(10, ["none"]));
    expect(r.options.map((o) => o.id)).toEqual([
      "screen_reader", "magnifier", "voice_control", "switch_access", "keyboard_only", "captions", "other", "none",
    ]);
    expect(r.options.find((o) => o.id === "none")?.count).toBe(10);
  });
});