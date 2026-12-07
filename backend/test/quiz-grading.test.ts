import { describe, expect, it } from "vitest";
import {
  gradeQuestion, normalizeText, scoreQuiz, toLearnerQuestion, validateQuestion, type Question,
} from "../src/modules/quizzes/grading";

const opts = (...correct: boolean[]) => correct.map((c, i) => ({ id: `o${i + 1}`, text: `Option ${i + 1}`, correct: c }));
const single: Question = { id: "q1", type: "single", prompt: "Pick one", points: 1, options: opts(false, true, false) };
const multi: Question = { id: "q2", type: "multiple", prompt: "Pick all", points: 2, options: opts(true, false, true) };
const tf: Question = { id: "q3", type: "truefalse", prompt: "True?", points: 1, answer: true };
const short: Question = { id: "q4", type: "short", prompt: "Capital?", points: 1, accepted: ["Kigali", "kigali city"] };

describe("single choice", () => {
  it("accepts only the correct option", () => {
    expect(gradeQuestion(single, "o2")).toBe(true);
    expect(gradeQuestion(single, "o1")).toBe(false);
  });
  it("rejects unknown ids, wrong shapes and blanks", () => {
    for (const a of ["o9", "", null, undefined, ["o2"], true]) expect(gradeQuestion(single, a as never)).toBe(false);
  });
});

describe("multiple choice", () => {
  it("needs exactly the correct set, in any order", () => {
    expect(gradeQuestion(multi, ["o3", "o1"])).toBe(true);
    expect(gradeQuestion(multi, ["o1"])).toBe(false);
    expect(gradeQuestion(multi, ["o1", "o2", "o3"])).toBe(false);
  });
  it("rejects repeated ids and non-text entries", () => {
    expect(gradeQuestion(multi, ["o1", "o1", "o3"])).toBe(false);
    expect(gradeQuestion(multi, [1, 3] as never)).toBe(false);
    expect(gradeQuestion(multi, "o1" as never)).toBe(false);
  });
});

describe("true or false", () => {
  it("compares real booleans only", () => {
    expect(gradeQuestion(tf, true)).toBe(true);
    expect(gradeQuestion(tf, false)).toBe(false);
    expect(gradeQuestion(tf, "true" as never)).toBe(false);
  });
});

describe("short text", () => {
  it("ignores case and surrounding spaces", () => {
    expect(gradeQuestion(short, "  KIGALI ")).toBe(true);
    expect(gradeQuestion(short, "Kigali City")).toBe(true);
  });
  it("does not accept partial, empty or overlong answers", () => {
    expect(gradeQuestion(short, "Kig")).toBe(false);
    expect(gradeQuestion(short, "   ")).toBe(false);
    expect(gradeQuestion(short, "kigali".padEnd(600, " "))).toBe(false);
  });
  it("treats an answer that looks like SQL or HTML as plain text", () => {
    expect(gradeQuestion(short, "'; DROP TABLE quiz; --")).toBe(false);
    expect(gradeQuestion(short, "<script>alert(1)</script>")).toBe(false);
  });
  it("normalizes composed and decomposed letters the same way", () => {
    expect(normalizeText("e\u0301")).toBe(normalizeText("\u00e9"));
  });
});

describe("scoring and the pass rule", () => {
  const all = [single, multi, tf, short]; // 5 points
  it("adds up points and rounds the shown percent down", () => {
    const s = scoreQuiz(all, { q1: "o2", q2: ["o1", "o3"], q3: true, q4: "no" }, 70);
    expect(s).toMatchObject({ earned: 4, total: 5, percent: 80, passed: true });
    expect(s.results.map((r) => r.correct)).toEqual([true, true, true, false]);
  });
  it("passes at exactly the pass mark and fails just below it", () => {
    expect(scoreQuiz([single, tf], { q1: "o2" }, 50).passed).toBe(true);
    expect(scoreQuiz([single, tf], {}, 50).passed).toBe(false);
  });
  it("never lets a rounded percent pass: 2 of 3 is 66%, not 67%", () => {
    const three: Question[] = [single, tf, { ...short, id: "q5" }];
    const s = scoreQuiz(three, { q1: "o2", q3: true }, 67);
    expect(s.percent).toBe(66);
    expect(s.passed).toBe(false);
  });
  it("treats missing answers as wrong and an empty quiz as not passed", () => {
    expect(scoreQuiz(all, {}, 70)).toMatchObject({ earned: 0, passed: false });
    expect(scoreQuiz([], {}, 0)).toMatchObject({ total: 0, percent: 0, passed: false });
  });
});

describe("what the browser may see", () => {
  it("never contains correct answers or accepted answers", () => {
    const text = JSON.stringify(all().map(toLearnerQuestion));
    expect(text).not.toContain("correct");
    expect(text).not.toContain("accepted");
    expect(text).not.toContain("kigali");
    expect(text).toContain("Option 1");
  });
  function all() {
    return [single, multi, tf, short];
  }
});

describe("question rules for instructors", () => {
  it("accepts valid questions", () => {
    for (const q of [single, multi, tf, short]) expect(validateQuestion(q)).toEqual([]);
  });
  it("explains each problem in plain words", () => {
    expect(validateQuestion({ ...single, prompt: " " })).toContain("Enter the question text.");
    expect(validateQuestion({ ...single, options: opts(true, true) })).toContain("Mark exactly one answer as correct.");
    expect(validateQuestion({ ...multi, options: opts(false, false) })).toContain("Mark at least one answer as correct.");
    expect(validateQuestion({ ...single, options: opts(true) })).toContain("Give between 2 and 8 answer options.");
    expect(validateQuestion({ ...short, accepted: [] })).toContain("Give between 1 and 10 accepted answers.");
    expect(validateQuestion({ ...short, accepted: ["Kigali", " KIGALI "] })).toContain("Accepted answers must be different from each other.");
    expect(validateQuestion({ ...tf, points: 0 })).toContain("Points must be a whole number from 1 to 10.");
  });
});