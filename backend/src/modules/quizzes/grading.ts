export type Option = { id: string; text: string; correct: boolean };
export type Question =
  | { id: string; type: "single" | "multiple"; prompt: string; points: number; options: Option[] }
  | { id: string; type: "truefalse"; prompt: string; points: number; answer: boolean }
  | { id: string; type: "short"; prompt: string; points: number; accepted: string[] };

// single: option id. multiple: option ids. truefalse: boolean. short: text.
export type Answer = string | string[] | boolean | null | undefined;

export const MAX_SHORT_ANSWER = 500;

// Case-insensitive, surrounding whitespace ignored.
export const normalizeText = (s: string): string => s.normalize("NFC").trim().toLowerCase();

export function gradeQuestion(q: Question, a: Answer): boolean {
  switch (q.type) {
    case "single":
      return typeof a === "string" && q.options.some((o) => o.id === a && o.correct);
    case "multiple": {
      if (!Array.isArray(a) || !a.every((x) => typeof x === "string")) return false;
      const chosen = new Set(a);
      if (chosen.size !== a.length) return false; // repeated ids are not a valid answer
      const correct = q.options.filter((o) => o.correct).map((o) => o.id);
      return chosen.size === correct.length && correct.every((id) => chosen.has(id));
    }
    case "truefalse":
      return typeof a === "boolean" && a === q.answer;
    case "short": {
      if (typeof a !== "string" || a.length > MAX_SHORT_ANSWER) return false;
      const given = normalizeText(a);
      return given !== "" && q.accepted.some((x) => normalizeText(x) === given);
    }
  }
}

export type QuizScore = {
  earned: number;
  total: number;
  percent: number; // shown to the learner, rounded down
  passed: boolean;
  results: { id: string; correct: boolean }[];
};

export function scoreQuiz(questions: Question[], answers: Record<string, Answer>, passMark: number): QuizScore {
  const results = questions.map((q) => ({ id: q.id, correct: gradeQuestion(q, answers[q.id]) }));
  const total = questions.reduce((n, q) => n + q.points, 0);
  const earned = questions.reduce((n, q, i) => n + (results[i]!.correct ? q.points : 0), 0);
  return {
    earned,
    total,
    percent: total === 0 ? 0 : Math.floor((100 * earned) / total),
    // Exact comparison, so 69.6% never counts as 70%.
    passed: total > 0 && earned * 100 >= passMark * total,
    results,
  };
}

export type LearnerQuestion =
  | { id: string; type: "single" | "multiple"; prompt: string; points: number; options: { id: string; text: string }[] }
  | { id: string; type: "truefalse" | "short"; prompt: string; points: number };

// What the browser may see before submission: never the answers.
export function toLearnerQuestion(q: Question): LearnerQuestion {
  if (q.type === "single" || q.type === "multiple") {
    return { id: q.id, type: q.type, prompt: q.prompt, points: q.points, options: q.options.map((o) => ({ id: o.id, text: o.text })) };
  }
  return { id: q.id, type: q.type, prompt: q.prompt, points: q.points };
}

// Problems the instructor must fix, in plain words. Empty means the question is valid.
export function validateQuestion(q: Question): string[] {
  const problems: string[] = [];
  if (q.prompt.trim() === "") problems.push("Enter the question text.");
  if (q.prompt.length > 2000) problems.push("The question text is too long. The limit is 2000 characters.");
  if (!Number.isInteger(q.points) || q.points < 1 || q.points > 10) problems.push("Points must be a whole number from 1 to 10.");

  if (q.type === "single" || q.type === "multiple") {
    if (q.options.length < 2 || q.options.length > 8) problems.push("Give between 2 and 8 answer options.");
    if (q.options.some((o) => o.text.trim() === "")) problems.push("Every answer option needs text.");
    if (new Set(q.options.map((o) => o.id)).size !== q.options.length) problems.push("Answer option ids must be different.");
    const correct = q.options.filter((o) => o.correct).length;
    if (q.type === "single" && correct !== 1) problems.push("Mark exactly one answer as correct.");
    if (q.type === "multiple" && correct < 1) problems.push("Mark at least one answer as correct.");
  }
  if (q.type === "short") {
    const clean = q.accepted.map(normalizeText);
    if (clean.length < 1 || clean.length > 10) problems.push("Give between 1 and 10 accepted answers.");
    if (clean.some((x) => x === "" || x.length > 200)) problems.push("Each accepted answer must have text, up to 200 characters.");
    if (new Set(clean).size !== clean.length) problems.push("Accepted answers must be different from each other.");
  }
  return problems;
}