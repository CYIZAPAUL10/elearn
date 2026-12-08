import { MAX_SHORT_ANSWER, type Answer, type Question } from "./grading";

export type Parsed = { ok: true; value: Answer } | { ok: false };

const fail: Parsed = { ok: false };

// Is this a possible answer to this question? null means "no answer" (clears it).
export function parseAnswer(q: Question, raw: unknown): Parsed {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  switch (q.type) {
    case "single":
      return typeof raw === "string" && q.options.some((o) => o.id === raw) ? { ok: true, value: raw } : fail;
    case "multiple": {
      if (!Array.isArray(raw) || !raw.every((x) => typeof x === "string")) return fail;
      const known = new Set(q.options.map((o) => o.id));
      const chosen = new Set(raw as string[]);
      if (chosen.size !== raw.length || ![...chosen].every((id) => known.has(id))) return fail;
      return { ok: true, value: raw.length === 0 ? null : (raw as string[]) };
    }
    case "truefalse":
      return typeof raw === "boolean" ? { ok: true, value: raw } : fail;
    case "short":
      if (typeof raw !== "string" || raw.length > MAX_SHORT_ANSWER) return fail;
      return { ok: true, value: raw.trim() === "" ? null : raw };
  }
}

// Saved answers overlaid with the answers sent now. Anything that is not a valid answer
// to a real question of this quiz is dropped, and null removes an answer.
export function mergeAnswers(questions: Question[], stored: unknown, incoming: unknown): Record<string, Answer> {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const out: Record<string, Answer> = {};
  const apply = (source: unknown) => {
    if (!source || typeof source !== "object" || Array.isArray(source)) return;
    for (const [id, raw] of Object.entries(source as Record<string, unknown>)) {
      const q = byId.get(id);
      if (!q) continue;
      const parsed = parseAnswer(q, raw);
      if (!parsed.ok) continue;
      if (parsed.value === null) delete out[id];
      else out[id] = parsed.value;
    }
  };
  apply(stored);
  apply(incoming);
  return out;
}