import { describe, expect, it } from "vitest";
import { mergeAnswers, parseAnswer } from "../src/modules/quizzes/answers";
import type { Question } from "../src/modules/quizzes/grading";

const opts = [{ id: "a", text: "A", correct: true }, { id: "b", text: "B", correct: false }, { id: "c", text: "C", correct: true }];
const single: Question = { id: "q1", type: "single", prompt: "p", points: 1, options: opts };
const multi: Question = { id: "q2", type: "multiple", prompt: "p", points: 1, options: opts };
const tf: Question = { id: "q3", type: "truefalse", prompt: "p", points: 1, answer: true };
const short: Question = { id: "q4", type: "short", prompt: "p", points: 1, accepted: ["x"] };
const all = [single, multi, tf, short];

describe("which answers are possible", () => {
  it("single choice needs a real option id", () => {
    expect(parseAnswer(single, "b")).toEqual({ ok: true, value: "b" });
    for (const bad of ["z", 1, ["a"], true]) expect(parseAnswer(single, bad).ok).toBe(false);
  });
  it("multiple choice needs a list of different real option ids", () => {
    expect(parseAnswer(multi, ["a", "c"])).toEqual({ ok: true, value: ["a", "c"] });
    expect(parseAnswer(multi, [])).toEqual({ ok: true, value: null });
    for (const bad of [["a", "a"], ["z"], "a", [1]]) expect(parseAnswer(multi, bad).ok).toBe(false);
  });
  it("true or false needs a real boolean", () => {
    expect(parseAnswer(tf, false)).toEqual({ ok: true, value: false });
    expect(parseAnswer(tf, "true").ok).toBe(false);
  });
  it("short text has a length limit, and blank means no answer", () => {
    expect(parseAnswer(short, "kigali")).toEqual({ ok: true, value: "kigali" });
    expect(parseAnswer(short, "   ")).toEqual({ ok: true, value: null });
    expect(parseAnswer(short, "x".repeat(501)).ok).toBe(false);
    expect(parseAnswer(short, 5).ok).toBe(false);
  });
  it("null clears any answer", () => {
    for (const q of all) expect(parseAnswer(q, null)).toEqual({ ok: true, value: null });
  });
});

describe("merging answers", () => {
  it("overlays new answers on saved ones and lets null remove one", () => {
    const merged = mergeAnswers(all, { q1: "a", q3: true }, { q1: "b", q3: null, q4: "kigali" });
    expect(merged).toEqual({ q1: "b", q4: "kigali" });
  });
  it("drops unknown questions and invalid answers, keeping the saved value", () => {
    const merged = mergeAnswers(all, { q1: "a" }, { q1: "nope", q99: "a", q2: ["z"] });
    expect(merged).toEqual({ q1: "a" });
  });
  it("copes with garbage input and cannot be polluted", () => {
    expect(mergeAnswers(all, null, "x")).toEqual({});
    expect(mergeAnswers(all, [], 5)).toEqual({});
    const merged = mergeAnswers(all, JSON.parse('{"__proto__": {"polluted": true}}'), JSON.parse('{"constructor": "x"}'));
    expect(merged).toEqual({});
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});