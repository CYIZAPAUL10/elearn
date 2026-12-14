import { describe, expect, it } from "vitest";
import { durationLabel, lessonsLabel } from "./public-courses-format";
describe("public course labels", () => {
  it("counts lessons", () => {
    expect(lessonsLabel(0)).toBe("0 lessons");
    expect(lessonsLabel(1)).toBe("1 lesson");
    expect(lessonsLabel(12)).toBe("12 lessons");
  });
  it("writes the time in words", () => {
    expect(durationLabel(null)).toBeNull();
    expect(durationLabel(0)).toBeNull();
    expect(durationLabel(1)).toBe("1 minute");
    expect(durationLabel(45)).toBe("45 minutes");
    expect(durationLabel(60)).toBe("1 hour");
    expect(durationLabel(90)).toBe("1 hour 30 minutes");
    expect(durationLabel(120)).toBe("2 hours");
    expect(durationLabel(121)).toBe("2 hours 1 minute");
  });
});