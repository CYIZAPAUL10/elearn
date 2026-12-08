export type AnswerType = "single" | "multiple" | "truefalse" | "short";
export type AnswerValue = string | string[] | boolean | null;

export const isAnswerType = (v: unknown): v is AnswerType =>
  v === "single" || v === "multiple" || v === "truefalse" || v === "short";

// The values a form field group sent (or holds), as one answer. null means no answer.
// The server checks every answer again, so this only shapes it.
export function toAnswer(type: AnswerType, values: string[]): AnswerValue {
  switch (type) {
    case "single":
      return values[0] ?? null;
    case "multiple":
      return values.length > 0 ? values : null;
    case "truefalse":
      return values[0] === "true" ? true : values[0] === "false" ? false : null;
    case "short": {
      const v = values[0] ?? "";
      return v.trim() === "" ? null : v;
    }
  }
}