import { describe, expect, it } from "vitest";
import { checkUploaded, mediaUrl, signParams } from "../src/modules/media/cloudinary";

describe("signing", () => {
  it("matches Cloudinary's documented example", () => {
    const sig = signParams(
      { eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: 1315060510 },
      "abcd",
    );
    expect(sig).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });
  it("does not depend on key order, and ignores empty values", () => {
    expect(signParams({ b: 2, a: 1 }, "s")).toBe(signParams({ a: 1, b: 2, c: "" }, "s"));
  });
});

describe("checking an uploaded file", () => {
  it("accepts a normal image", () => {
    expect(checkUploaded("image", { resource_type: "image", format: "PNG", bytes: 1000 })).toEqual({ ok: true });
  });
  it("refuses wrong type, wrong format, too big, empty", () => {
    expect(checkUploaded("image", { resource_type: "video", format: "mp4", bytes: 1 }).ok).toBe(false);
    expect(checkUploaded("image", { resource_type: "image", format: "svg", bytes: 1 }).ok).toBe(false);
    expect(checkUploaded("image", { resource_type: "image", format: "png", bytes: 6 * 1048576 }).ok).toBe(false);
    expect(checkUploaded("video", { resource_type: "video", format: "mp4", bytes: 0 }).ok).toBe(false);
    expect(checkUploaded("video", { resource_type: "video", format: "mp4", bytes: 201 * 1048576 }).ok).toBe(false);
  });
  it("builds an https address", () => {
    expect(mediaUrl("demo", "image", "a/b", "png")).toBe("https://res.cloudinary.com/demo/image/upload/a/b.png");
  });
});