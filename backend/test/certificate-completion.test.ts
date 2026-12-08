import { describe, expect, it } from "vitest";
import { isComplete } from "../src/modules/certificates/completion";
import { newCode } from "../src/modules/certificates/issue";

const base = { requiredLessons: 3, completedLessons: 3, requiredQuizzes: 1, passedQuizzes: 1 };

describe("when a course is complete", () => {
  it("needs every required lesson and every required quiz", () => {
    expect(isComplete(base)).toBe(true);
    expect(isComplete({ ...base, completedLessons: 2 })).toBe(false);
    expect(isComplete({ ...base, passedQuizzes: 0 })).toBe(false);
  });
  it("is complete with only lessons, or only quizzes", () => {
    expect(isComplete({ ...base, requiredQuizzes: 0, passedQuizzes: 0 })).toBe(true);
    expect(isComplete({ ...base, requiredLessons: 0, completedLessons: 0 })).toBe(true);
  });
  it("never completes a course with nothing required", () => {
    expect(isComplete({ requiredLessons: 0, completedLessons: 0, requiredQuizzes: 0, passedQuizzes: 0 })).toBe(false);
  });
});

describe("certificate codes", () => {
  it("carry at least 128 bits and use only address-safe characters", () => {
    const code = newCode();
    expect(Buffer.from(code, "base64url").length).toBeGreaterThanOrEqual(16);
    expect(code).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });
  it("are different every time", () => {
    expect(new Set(Array.from({ length: 2000 }, newCode)).size).toBe(2000);
  });
});