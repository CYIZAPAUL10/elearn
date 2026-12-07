import { describe, expect, it } from "vitest";
import { QUOTA, checkQuota } from "../src/modules/media/quota";
import { formatMatches, sniff } from "../src/modules/media/sniff";
import { validateVtt } from "../src/modules/media/video";

const bytes = (...n: number[]) => Uint8Array.from([...n, ...new Array(Math.max(0, 16 - n.length)).fill(0)]);
const text = (s: string) => Uint8Array.from([...s].map((c) => c.charCodeAt(0)).concat(new Array(16).fill(0)));

describe("sniffing file contents", () => {
  it("recognises the allowed types", () => {
    expect(sniff(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpg");
    expect(sniff(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("png");
    expect(sniff(text("GIF89a"))).toBe("gif");
    expect(sniff(text("RIFF\0\0\0\0WEBP"))).toBe("webp");
    expect(sniff(bytes(0x1a, 0x45, 0xdf, 0xa3))).toBe("webm");
    expect(sniff(text("\0\0\0\x18ftypmp42"))).toBe("mp4");
    expect(sniff(text("\0\0\0\x14ftypqt  "))).toBe("mov");
  });
  it("refuses renamed executables, scripts, SVG, HTML, empty and short files", () => {
    expect(sniff(text("MZ\x90\0\x03"))).toBeNull(); // Windows program
    expect(sniff(text("\x7fELF\x02\x01\x01"))).toBeNull(); // Linux program
    expect(sniff(text("<svg onload=alert(1)>"))).toBeNull();
    expect(sniff(text("<html><script>x</script>"))).toBeNull();
    expect(sniff(text("#!/bin/sh\nrm -rf /"))).toBeNull();
    expect(sniff(new Uint8Array(0))).toBeNull();
    expect(sniff(bytes(0xff, 0xd8))).toBeNull();
  });
  it("needs the reported type to agree with the contents", () => {
    expect(formatMatches("jpg", "jpg")).toBe(true);
    expect(formatMatches("jpeg", "jpg")).toBe(true);
    expect(formatMatches("PNG", "png")).toBe(true);
    expect(formatMatches("mp4", "mov")).toBe(true);
    expect(formatMatches("mov", "mp4")).toBe(true);
    expect(formatMatches("png", "jpg")).toBe(false);
    expect(formatMatches("mp4", "webm")).toBe(false);
    expect(formatMatches("png", null)).toBe(false);
  });
});

describe("quotas", () => {
  it("allows normal use and stops at the limits", () => {
    expect(checkQuota({ uploadsLastHour: 0, courseBytes: 0 }).ok).toBe(true);
    expect(checkQuota({ uploadsLastHour: QUOTA.uploadsPerHour - 1, courseBytes: 0 }).ok).toBe(true);
    expect(checkQuota({ uploadsLastHour: QUOTA.uploadsPerHour, courseBytes: 0 }).ok).toBe(false);
    expect(checkQuota({ uploadsLastHour: 0, courseBytes: QUOTA.courseBytes }).ok).toBe(false);
  });
});

describe("caption errors name the line", () => {
  it("points at the broken timing line", () => {
    const r = validateVtt("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nOk\n\n00:00:03,000 --> 00:00:04.000\nBad comma");
    expect(r).toMatchObject({ ok: false, line: 6 });
    expect((r as { reason: string }).reason).toContain("Line 6");
  });
});