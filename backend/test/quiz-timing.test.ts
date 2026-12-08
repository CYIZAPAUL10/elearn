import { describe, expect, it } from "vitest";
import { GRACE_MS, canExtend, extendedDeadline, isLate, isTimedOut, phaseOf } from "../src/modules/quizzes/timing";

const at = (ms: number) => new Date(1_000_000 + ms);
const timed = { deadline: at(0), extended: false };

describe("what the clock says", () => {
  it("has no limit when there is no deadline", () => {
    expect(phaseOf({ deadline: null, extended: false }, at(9e9))).toBe("untimed");
  });
  it("is open until the deadline, then in a short grace period, then expired", () => {
    expect(phaseOf(timed, at(-1))).toBe("open");
    expect(phaseOf(timed, at(0))).toBe("open");
    expect(phaseOf(timed, at(1))).toBe("grace");
    expect(phaseOf(timed, at(GRACE_MS))).toBe("grace");
    expect(phaseOf(timed, at(GRACE_MS + 1))).toBe("expired");
  });
  it("never closes an attempt that has an extension", () => {
    expect(phaseOf({ deadline: at(0), extended: true }, at(9e9))).toBe("open");
  });
});

describe("extending", () => {
  it("doubles the limit counted from the start", () => {
    expect(extendedDeadline(at(0), 30).getTime() - at(0).getTime()).toBe(60 * 60_000);
  });
  it("is possible once, while there is still time or grace", () => {
    expect(canExtend(timed, at(-5000))).toBe(true);
    expect(canExtend(timed, at(1000))).toBe(true);
    expect(canExtend(timed, at(GRACE_MS + 1))).toBe(false);
    expect(canExtend({ deadline: at(0), extended: true }, at(-5000))).toBe(false);
    expect(canExtend({ deadline: null, extended: false }, at(0))).toBe(false);
  });
});

describe("how a submission is described", () => {
  it("marks a submission long after the deadline as late, but not one inside the grace period", () => {
    expect(isLate({ deadline: at(0), submittedAt: at(GRACE_MS) })).toBe(false);
    expect(isLate({ deadline: at(0), submittedAt: at(GRACE_MS + 1) })).toBe(true);
    expect(isLate({ deadline: null, submittedAt: at(5) })).toBe(false);
  });
  it("recognises a submission the server made when time ran out", () => {
    expect(isTimedOut({ deadline: at(0), submittedAt: at(0) })).toBe(true);
    expect(isTimedOut({ deadline: at(0), submittedAt: at(3000) })).toBe(false);
    expect(isTimedOut({ deadline: null, submittedAt: at(0) })).toBe(false);
  });
});