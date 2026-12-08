import { z } from "zod";
import type { Option, Question } from "./grading";

const optionIn = z.object({
  id: z.string().trim().min(1).max(40),
  text: z.string().max(500),
  correct: z.boolean(),
});

// One question as the instructor edits it. Every field is always present;
// only the ones that belong to the type are stored.
export const draftIn = z.object({
  type: z.enum(["single", "multiple", "truefalse", "short"]),
  prompt: z.string().max(5000),
  points: z.number().int().min(0).max(1000),
  explanation: z.string().max(2000).default(""),
  options: z.array(optionIn).max(20).default([]),
  answer: z.boolean().default(true),
  accepted: z.array(z.string().max(500)).max(20).default([]),
});
export type Draft = z.output<typeof draftIn>;

export const quizBody = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(200),
  instructions: z.string().max(5000).default(""),
  required: z.boolean().default(true),
  passMark: z.number().int().min(0).max(100),
  maxAttempts: z.number().int().min(1).max(20).nullable().default(null),
  timeLimitMinutes: z.number().int().min(1).max(480).nullable().default(null),
  questions: z.array(draftIn).max(50),
});

export function draftToConfig(d: Draft): Record<string, unknown> {
  if (d.type === "single" || d.type === "multiple") return { options: d.options };
  if (d.type === "truefalse") return { answer: d.answer };
  return { accepted: d.accepted };
}

type Row = { type: string; prompt: string; points: number; explanation: string; config: unknown };

// A stored row back to an editable question. Damaged config becomes an incomplete
// question, which the validation then reports, instead of an error.
export function rowToDraft(row: Row): Draft {
  const cfg =
    row.config && typeof row.config === "object" && !Array.isArray(row.config)
      ? (row.config as Record<string, unknown>)
      : {};
  const type = draftIn.shape.type.safeParse(row.type);
  const options = z.array(optionIn).safeParse(cfg.options);
  const accepted = z.array(z.string()).safeParse(cfg.accepted);
  const t = type.success ? type.data : "single";
  return {
    type: t,
    prompt: row.prompt,
    points: row.points,
    explanation: row.explanation,
    options: (t === "single" || t === "multiple") && options.success ? options.data : [],
    answer: t === "truefalse" && typeof cfg.answer === "boolean" ? cfg.answer : true,
    accepted: t === "short" && accepted.success ? accepted.data : [],
  };
}

export function toQuestion(d: Draft, id: string): Question {
  const base = { id, prompt: d.prompt, points: d.points };
  if (d.type === "single" || d.type === "multiple") return { ...base, type: d.type, options: d.options as Option[] };
  if (d.type === "truefalse") return { ...base, type: "truefalse", answer: d.answer };
  return { ...base, type: "short", accepted: d.accepted };
}

const comparable = (d: Draft) =>
  JSON.stringify([
    d.type,
    d.prompt,
    d.points,
    d.explanation,
    d.type === "single" || d.type === "multiple" ? d.options.map((o) => [o.id, o.text, o.correct]) : null,
    d.type === "truefalse" ? d.answer : null,
    d.type === "short" ? d.accepted : null,
  ]);

// Used to decide whether a save changes the questions. Fields that do not belong to a type are ignored.
export function sameQuestions(a: Draft[], b: Draft[]): boolean {
  return a.length === b.length && a.every((d, i) => comparable(d) === comparable(b[i]!));
}