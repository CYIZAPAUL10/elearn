import { describe, expect, it } from "vitest";
import { validateQuestion } from "../src/modules/quizzes/grading";
import { draftToConfig, quizBody, rowToDraft, sameQuestions, toQuestion, type Draft } from "../src/modules/quizzes/model";

const single: Draft = {
  type: "single", prompt: "Pick one", points: 1, explanation: "",
  options: [{ id: "a", text: "A", correct: true }, { id: "b", text: "B", correct: false }],
  answer: true, accepted: [],
};

describe("quiz input", () => {
  it("fills in defaults and accepts a minimal quiz", () => {
    const r = quizBody.safeParse({ title: " Module 1 quiz ", passMark: 70, questions: [{ type: "truefalse", prompt: "Yes?", points: 1 }] });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data).toMatchObject({ title: "Module 1 quiz", required: true, maxAttempts: null, timeLimitMinutes: null });
      expect(r.data.questions[0]).toMatchObject({ explanation: "", options: [], answer: true, accepted: [] });
    }
  });
  it("rejects a pass mark outside 0 to 100, a bad attempt limit and a blank title", () => {
    expect(quizBody.safeParse({ title: "x", passMark: 101, questions: [] }).success).toBe(false);
    expect(quizBody.safeParse({ title: "x", passMark: 70, maxAttempts: 0, questions: [] }).success).toBe(false);
    expect(quizBody.safeParse({ title: " ", passMark: 70, questions: [] }).success).toBe(false);
  });
  it("rejects an unknown question type and too many questions", () => {
    expect(quizBody.safeParse({ title: "x", passMark: 70, questions: [{ type: "essay", prompt: "x", points: 1 }] }).success).toBe(false);
    const many = Array.from({ length: 51 }, () => ({ type: "truefalse", prompt: "x", points: 1 }));
    expect(quizBody.safeParse({ title: "x", passMark: 70, questions: many }).success).toBe(false);
  });
});

describe("storing and reading questions", () => {
  it("keeps only what belongs to the type", () => {
    expect(draftToConfig({ ...single, answer: false, accepted: ["x"] })).toEqual({ options: single.options });
    expect(draftToConfig({ ...single, type: "truefalse", answer: false })).toEqual({ answer: false });
    expect(draftToConfig({ ...single, type: "short", accepted: ["x"] })).toEqual({ accepted: ["x"] });
  });
  it("round-trips a question", () => {
    const row = { type: single.type, prompt: single.prompt, points: 1, explanation: "", config: draftToConfig(single) };
    expect(rowToDraft(row)).toEqual(single);
  });
  it("turns damaged stored data into a question that validation reports", () => {
    for (const config of [null, [], "x", {}, { options: "nope" }]) {
      const d = rowToDraft({ type: "single", prompt: "Q", points: 1, explanation: "", config });
      expect(validateQuestion(toQuestion(d, "q")).length).toBeGreaterThan(0);
    }
    expect(rowToDraft({ type: "weird", prompt: "Q", points: 1, explanation: "", config: {} }).type).toBe("single");
  });
});

describe("telling whether a save changes the questions", () => {
  it("ignores fields that do not belong to the type and spots real changes", () => {
    const tf: Draft = { ...single, type: "truefalse", answer: true, options: [] };
    expect(sameQuestions([tf], [{ ...tf, options: single.options, accepted: ["x"] }])).toBe(true);
    expect(sameQuestions([single], [{ ...single, prompt: "Pick two" }])).toBe(false);
    expect(sameQuestions([single], [{ ...single, options: [{ id: "a", text: "A", correct: false }, single.options[1]!] }])).toBe(false);
    expect(sameQuestions([single], [])).toBe(false);
  });
});