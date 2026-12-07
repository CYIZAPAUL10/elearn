import { describe, expect, it } from "vitest";
import { reachedThreshold } from "./completion";

describe("the 90% rule", () => {
  it("is reached at 90% and not before", () => {
    expect(reachedThreshold(89, 100)).toBe(false);
    expect(reachedThreshold(90, 100)).toBe(true);
    expect(reachedThreshold(100, 100)).toBe(true);
  });
  it("never fires without a real duration", () => {
    expect(reachedThreshold(5, 0)).toBe(false);
    expect(reachedThreshold(5, NaN)).toBe(false);
    expect(reachedThreshold(5, Infinity)).toBe(false);
  });
});