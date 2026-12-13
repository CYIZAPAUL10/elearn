import { describe, expect, it } from "vitest";
import { countLabel } from "./at";

describe("totals of assistive technology", () => {
  it("shows a number when there is one", () => {
    expect(countLabel(14, 10)).toBe("14");
  });
  it("says 'fewer than' for a hidden number, never zero", () => {
    expect(countLabel(null, 10)).toBe("fewer than 10");
  });
});