import { describe, expect, it } from "vitest";
import { checkUploaded, LIMITS } from "../src/modules/media/cloudinary";
import { formatMatches, sniff } from "../src/modules/media/sniff";

const bytes = (...b: number[]) => Uint8Array.from([...b, ...new Array(Math.max(0, 32 - b.length)).fill(0x41)]);
const text = (s: string) => Uint8Array.from([...s.padEnd(32, " ")].map((c) => c.charCodeAt(0)));

describe("disguised files are rejected by their contents", () => {
  it("a Windows executable renamed to .jpg", () => {
    const exe = bytes(0x4d, 0x5a, 0x90, 0x00);
    expect(sniff(exe)).toBeNull();
    expect(formatMatches("jpg", sniff(exe))).toBe(false);
  });
  it("a Linux executable renamed to .png", () => {
    const elf = bytes(0x7f, 0x45, 0x4c, 0x46);
    expect(formatMatches("png", sniff(elf))).toBe(false);
  });
  it("a PHP script renamed to .jpg", () => {
    expect(formatMatches("jpg", sniff(text("<?php system($_GET['c']); ?>")))).toBe(false);
  });
  it("an HTML page with a script renamed to .png", () => {
    expect(formatMatches("png", sniff(text("<html><script>alert(1)</script>")))).toBe(false);
  });
  it("an SVG renamed to .png (SVG can carry script)", () => {
    expect(formatMatches("png", sniff(text("<svg xmlns='http://www.w3.org/2000/svg'>")))).toBe(false);
  });
  it("a zip archive renamed to .mp4", () => {
    expect(formatMatches("mp4", sniff(bytes(0x50, 0x4b, 0x03, 0x04)))).toBe(false);
  });
  it("an empty or truncated file", () => {
    expect(sniff(new Uint8Array(0))).toBeNull();
    expect(sniff(bytes(0xff, 0xd8, 0xff).subarray(0, 8))).toBeNull();
  });
});

describe("declared type must match the real type", () => {
  it("a JPEG declared as png, and a PNG declared as jpg", () => {
    const jpg = bytes(0xff, 0xd8, 0xff, 0xe0);
    const png = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    expect(sniff(jpg)).toBe("jpg");
    expect(formatMatches("png", sniff(jpg))).toBe(false);
    expect(formatMatches("jpg", sniff(png))).toBe(false);
  });
  it("a video container declared as an image", () => {
    const mp4 = bytes(0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32);
    expect(sniff(mp4)).toBe("mp4");
    expect(formatMatches("jpg", sniff(mp4))).toBe(false);
  });
  it("jpeg and jpg are the same type", () => {
    expect(formatMatches("jpeg", "jpg")).toBe(true);
  });
});

describe("a polyglot is still only an image", () => {
  // A real JPEG with a script appended passes the type check, because the first bytes are a JPEG.
  // It is safe because files are served from the Cloudinary domain as images, never as pages,
  // and the CSP allows images from there but no scripts from it. This test records that limit.
  it("passes the content check, so safety depends on how it is served", () => {
    const poly = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...text("<script>alert(1)</script>")]);
    expect(sniff(poly)).toBe("jpg");
  });
});

describe("what Cloudinary reports is checked as well", () => {
  const ok = { resource_type: "image", format: "png", bytes: 1000 };
  it("accepts a normal image", () => {
    expect(checkUploaded("image", ok).ok).toBe(true);
  });
  it("rejects an oversized image and video", () => {
    expect(checkUploaded("image", { ...ok, bytes: LIMITS.image.maxBytes + 1 }).ok).toBe(false);
    expect(checkUploaded("video", { resource_type: "video", format: "mp4", bytes: LIMITS.video.maxBytes + 1 }).ok).toBe(false);
  });
  it("rejects executable and script formats", () => {
    for (const format of ["exe", "php", "html", "svg", "js", "sh", "bat"]) {
      expect(checkUploaded("image", { ...ok, format }).ok).toBe(false);
    }
  });
  it("rejects a double-extension result", () => {
    expect(checkUploaded("image", { ...ok, format: "php.jpg" }).ok).toBe(false);
  });
  it("rejects a raw file claimed as an image, and zero or missing sizes", () => {
    expect(checkUploaded("image", { ...ok, resource_type: "raw" }).ok).toBe(false);
    expect(checkUploaded("image", { ...ok, bytes: 0 }).ok).toBe(false);
    expect(checkUploaded("image", { resource_type: "image", format: "png" }).ok).toBe(false);
  });
});