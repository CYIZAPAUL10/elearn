export type QuestionType = "single" | "multiple" | "truefalse" | "short";
export type OptionDraft = { id: string; text: string; correct: boolean };
export type QuestionDraft = {
  key: string;
  type: QuestionType;
  prompt: string;
  points: number;
  explanation: string;
  options: OptionDraft[];
  answer: boolean;
  accepted: string[];
};
export type Settings = {
  title: string;
  instructions: string;
  required: boolean;
  passMark: string;
  maxAttempts: string;
  timeLimitMinutes: string;
};
export type Problem = { question: number; messages: string[] };

export const TYPE_LABEL: Record<QuestionType, string> = {
  single: "Single choice (one correct answer)",
  multiple: "Multiple choice (one or more correct answers)",
  truefalse: "True or false",
  short: "Short text answer",
};
export const MAX_OPTIONS = 8;
export const MAX_ACCEPTED = 10;
export const MAX_QUESTIONS = 50;

export const EMPTY_SETTINGS: Settings = {
  title: "",
  instructions: "",
  required: true,
  passMark: "70",
  maxAttempts: "",
  timeLimitMinutes: "",
};

export const blankOption = (makeId: () => string): OptionDraft => ({ id: makeId(), text: "", correct: false });

export function newQuestion(type: QuestionType, makeId: () => string): QuestionDraft {
  const choice = type === "single" || type === "multiple";
  return {
    key: makeId(),
    type,
    prompt: "",
    points: 1,
    explanation: "",
    options: choice ? [blankOption(makeId), blankOption(makeId)] : [],
    answer: true,
    accepted: type === "short" ? [""] : [],
  };
}

// Changing the type keeps the text, points and explanation and starts the rest fresh.
export function changeType(q: QuestionDraft, type: QuestionType, makeId: () => string): QuestionDraft {
  const fresh = newQuestion(type, makeId);
  return { ...fresh, key: q.key, prompt: q.prompt, points: q.points, explanation: q.explanation };
}

export function moveItem<T>(items: T[], index: number, dir: "up" | "down"): T[] {
  const to = dir === "up" ? index - 1 : index + 1;
  if (index < 0 || index >= items.length || to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[index], next[to]] = [next[to] as T, next[index] as T];
  return next;
}

// Single choice allows exactly one correct option; multiple choice allows any number.
export function setCorrect(q: QuestionDraft, optionId: string, correct: boolean): QuestionDraft {
  return {
    ...q,
    options: q.options.map((o) =>
      q.type === "single" ? { ...o, correct: o.id === optionId } : o.id === optionId ? { ...o, correct } : o,
    ),
  };
}

const whole = (s: string): number | null => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : null);

export type Built =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; message: string };

export function toBody(settings: Settings, questions: QuestionDraft[]): Built {
  if (settings.title.trim() === "") return { ok: false, message: "Enter a title for the quiz." };
  const passMark = whole(settings.passMark);
  if (passMark === null || passMark > 100) return { ok: false, message: "The pass mark must be a whole number from 0 to 100." };
  let maxAttempts: number | null = null;
  if (settings.maxAttempts.trim() !== "") {
    maxAttempts = whole(settings.maxAttempts);
    if (maxAttempts === null || maxAttempts < 1 || maxAttempts > 20) {
      return { ok: false, message: "Attempts allowed must be a whole number from 1 to 20, or empty for no limit." };
    }
  }
  let timeLimitMinutes: number | null = null;
  if (settings.timeLimitMinutes.trim() !== "") {
    timeLimitMinutes = whole(settings.timeLimitMinutes);
    if (timeLimitMinutes === null || timeLimitMinutes < 1 || timeLimitMinutes > 480) {
      return { ok: false, message: "The time limit must be a whole number of minutes from 1 to 480, or empty for no limit." };
    }
  }
  return {
    ok: true,
    body: {
      title: settings.title.trim(),
      instructions: settings.instructions,
      required: settings.required,
      passMark,
      maxAttempts,
      timeLimitMinutes,
      questions: questions.map((q) => ({
        type: q.type,
        prompt: q.prompt,
        points: Number.isInteger(q.points) ? q.points : 0,
        explanation: q.explanation,
        options: q.options,
        answer: q.answer,
        accepted: q.accepted,
      })),
    },
  };
}

export type ApiQuestion = Omit<QuestionDraft, "key"> & { id: string };
export type ApiQuiz = {
  id: string;
  title: string;
  instructions: string;
  required: boolean;
  passMark: number;
  maxAttempts: number | null;
  timeLimitMinutes: number | null;
  published: boolean;
  locked: boolean;
  questions: ApiQuestion[];
};

export function fromApi(q: ApiQuiz) {
  const settings: Settings = {
    title: q.title,
    instructions: q.instructions,
    required: q.required,
    passMark: String(q.passMark),
    maxAttempts: q.maxAttempts === null ? "" : String(q.maxAttempts),
    timeLimitMinutes: q.timeLimitMinutes === null ? "" : String(q.timeLimitMinutes),
  };
  const questions: QuestionDraft[] = q.questions.map(({ id, ...rest }) => ({
    ...rest,
    key: id,
    accepted: rest.type === "short" && rest.accepted.length === 0 ? [""] : rest.accepted,
  }));
  return { settings, questions, published: q.published, locked: q.locked };
}

export function describeProblems(problems: Problem[]): string[] {
  return problems.flatMap((p) => p.messages.map((m) => `Question ${p.question}: ${m}`));
}

type Failure = { message?: unknown; fields?: unknown; problems?: unknown } | null;

// Plain-words messages for a failed save or publish.
export function failureMessages(status: number, data: Failure): string[] {
  const out: string[] = [];
  if (data && typeof data.message === "string") out.push(data.message);
  if (data && Array.isArray(data.problems)) out.push(...describeProblems(data.problems as Problem[]));
  if (out.length === 0 && data && data.fields && typeof data.fields === "object") {
    out.push("Some quiz settings are not valid. Check the title, pass mark, attempts and time limit.");
  }
  if (out.length === 0) {
    out.push(
      status === 401 || status === 403
        ? "You are not allowed to change this quiz. Sign in again."
        : "The quiz could not be saved. Please try again.",
    );
  }
  return out;
}