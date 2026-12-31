import { describe, expect, it } from "vitest";
import { SOCIAL_LINKS } from "./social";

describe("social media links", () => {
  it("all use a safe, complete address and appear once", () => {
    for (const link of SOCIAL_LINKS) {
      expect(new URL(link.href).protocol, link.name).toBe("https:");
      expect(new URL(link.href).pathname.length, link.name).toBeGreaterThan(1);
    }
    expect(new Set(SOCIAL_LINKS.map((l) => l.name)).size).toBe(SOCIAL_LINKS.length);
  });
});
