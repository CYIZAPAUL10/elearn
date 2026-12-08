import { describe, expect, it } from "vitest";
import {
  EMPTY_SETTINGS, changeType, describeProblems, failureMessages, fromApi, moveItem,
  newQuestion, setCorrect, toBody, type ApiQuiz, type QuestionDraft,
} from "./editor";
let n = 0;
const id = () => `id${++n}`;

describe("new questions", () => {
  it("start with the right shape for each type", () => {
    expect(newQuestion("single", id).options).toHaveLength(2);
    expect(newQuestion("truefalse", id).options).toEqual([]);
    expect(newQuestion("short", id).accepted).toEqual([""]);
  });
  it("keep text but reset the answers when the type changes", () => {
    const q = { ...newQuestion("single", id), prompt: "Why?", points: 3, explanation: "Because" };
    const t = changeType(q, "short", id);
    expect(t).toMatchObject({ key: q.key, type: "short", prompt: "Why?", points: 3, explanation: "Because", options: [], accepted: [""] });
  });
});

describe("correct answers", () => {
  const base = newQuestion("single", id);
  const [a, b] = base.options;
  it("single choice allows one correct option", () => {
    const q = setCorrect(setCorrect(base, a!.id, true), b!.id, true);
    expect(q.options.map((o) => o.correct)).toEqual([false, true]);
  });
  it("multiple choice allows several and can clear one", () => {
    let q: QuestionDraft = { ...base, type: "multiple" };
    q = setCorrect(setCorrect(q, a!.id, true), b!.id, true);
    expect(q.options.map((o) => o.correct)).toEqual([true, true]);
    expect(setCorrect(q, a!.id, false).options.map((o) => o.correct)).toEqual([false, true]);
  });
});

describe("moving questions", () => {
  it("swaps neighbours and ignores the ends", () => {
    expect(moveItem([1, 2, 3], 1, "up")).toEqual([2, 1, 3]);
    expect(moveItem([1, 2, 3], 1, "down")).toEqual([1, 3, 2]);
    expect(moveItem([1, 2, 3], 0, "up")).toEqual([1, 2, 3]);
    expect(moveItem([1, 2, 3], 2, "down")).toEqual([1, 2, 3]);
  });
});

describe("building the request", () => {
  const ok = { ...EMPTY_SETTINGS, title: " Quiz " };
  it("accepts good settings and trims the title", () => {
    const r = toBody(ok, []);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.body).toMatchObject({ title: "Quiz", passMark: 70, maxAttempts: null, timeLimitMinutes: null });
  });
  it("explains each bad setting", () => {
    expect(toBody({ ...ok, title: " " }, [])).toEqual({ ok: false, message: "Enter a title for the quiz." });
    for (const passMark of ["", "101", "7.5", "-1", "abc"]) expect(toBody({ ...ok, passMark }, []).ok).toBe(false);
    for (const maxAttempts of ["0", "21", "x"]) expect(toBody({ ...ok, maxAttempts }, []).ok).toBe(false);
    for (const timeLimitMinutes of ["0", "481", "1.5"]) expect(toBody({ ...ok, timeLimitMinutes }, []).ok).toBe(false);
    expect(toBody({ ...ok, maxAttempts: "3", timeLimitMinutes: "30" }, []).ok).toBe(true);
  });
});

describe("reading a saved quiz", () => {
  const api: ApiQuiz = {
    id: "z", title: "T", instructions: "", required: false, passMark: 60, maxAttempts: 2, timeLimitMinutes: null,
    published: true, locked: true,
    questions: [{ id: "q1", type: "short", prompt: "P", points: 1, explanation: "", options: [], answer: true, accepted: [] }],
  };
  it("turns numbers into text fields and keeps ids as keys", () => {
    const r = fromApi(api);
    expect(r.settings).toMatchObject({ passMark: "60", maxAttempts: "2", timeLimitMinutes: "" });
    expect(r.questions[0]).toMatchObject({ key: "q1", accepted: [""] });
    expect(r).toMatchObject({ published: true, locked: true });
  });
});

describe("messages", () => {
  it("numbers the questions in problem lists", () => {
    expect(describeProblems([{ question: 2, messages: ["Enter the question text."] }])).toEqual([
      "Question 2: Enter the question text.",
    ]);
  });
  it("prefers the server's message, and always says something", () => {
    expect(failureMessages(409, { message: "Locked." })).toEqual(["Locked."]);
    expect(failureMessages(400, { fields: { title: ["x"] } })[0]).toContain("settings are not valid");
    expect(failureMessages(403, null)[0]).toContain("not allowed");
    expect(failureMessages(500, null)[0]).toContain("could not be saved");
  });
});