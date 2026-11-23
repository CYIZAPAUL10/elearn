import { describe, expect, it } from "vitest";
import { checkImageFile } from "./upload";

describe("image file check", () => {
  it("accepts normal images up to 5 MB", () => {
    expect(checkImageFile({ size: 1000, type: "image/png" })).toBeNull();
    expect(checkImageFile({ size: 5 * 1024 * 1024, type: "image/jpeg" })).toBeNull();
  });
  it("refuses too large, empty, and other types including SVG", () => {
    expect(checkImageFile({ size: 5 * 1024 * 1024 + 1, type: "image/png" })).toContain("5 MB");
    expect(checkImageFile({ size: 0, type: "image/png" })).toContain("empty");
    expect(checkImageFile({ size: 10, type: "image/svg+xml" })).toContain("JPG");
    expect(checkImageFile({ size: 10, type: "application/pdf" })).toContain("JPG");
  });
});