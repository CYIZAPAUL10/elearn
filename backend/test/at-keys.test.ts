import { describe, expect, it } from "vitest";
import { parseKeys } from "../src/modules/at/keys";

const b64 = (n: number) => Buffer.alloc(32, n).toString("base64");

describe("AT key setting", () => {
  it("is empty when nothing is set", () => {
    expect(parseKeys(undefined)).toEqual([]);
    expect(parseKeys("  ")).toEqual([]);
  });
  it("reads several labelled keys, newest first", () => {
    const keys = parseKeys(`k2:${b64(2)}, k1:${b64(1)}`);
    expect(keys.map((k) => k.id)).toEqual(["k2", "k1"]);
    expect(keys[0]?.bytes.length).toBe(32);
  });
  it("refuses a badly written or too short key", () => {
    expect(() => parseKeys(b64(1))).toThrow();
    expect(() => parseKeys("k1:abc")).toThrow();
    expect(() => parseKeys(`bad label:${b64(1)}`)).toThrow();
  });
});