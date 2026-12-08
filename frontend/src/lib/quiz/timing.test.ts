import { describe, expect, it } from "vitest";
import { crossedWarnings, formatRemaining, speakRemaining } from "./timing";

describe("showing the time left", () => {
  it("formats minutes and seconds, and hours when needed", () => {
    expect(formatRemaining(754_000)).toBe("12:34");
    expect(formatRemaining(5_000)).toBe("0:05");
    expect(formatRemaining(3_723_000)).toBe("1:02:03");
    expect(formatRemaining(-50)).toBe("0:00");
  });
  it("rounds partial seconds up, so zero is shown only at zero", () => {
    expect(formatRemaining(400)).toBe("0:01");
    expect(formatRemaining(0)).toBe("0:00");
  });
});

describe("saying the time left", () => {
  it("uses words with the right plurals", () => {
    expect(speakRemaining(754_000)).toBe("12 minutes and 34 seconds");
    expect(speakRemaining(61_000)).toBe("1 minute and 1 second");
    expect(speakRemaining(3_660_000)).toBe("1 hour and 1 minute");
    expect(speakRemaining(0)).toBe("0 seconds");
  });
});

describe("warnings", () => {
  it("fire once as each moment is passed", () => {
    expect(crossedWarnings(301_000, 299_000)).toEqual([300_000]);
    expect(crossedWarnings(299_000, 298_000)).toEqual([]);
    expect(crossedWarnings(121_000, 59_000)).toEqual([120_000, 60_000]);
  });
});