import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

describe("experiment pages are not shipped", () => {
  it("has no /spike route in the app", () => {
    expect(existsSync(here("../app/spike"))).toBe(false);
  });
  it("has no spike files in public", () => {
    expect(existsSync(here("../../public/spike"))).toBe(false);
  });
});