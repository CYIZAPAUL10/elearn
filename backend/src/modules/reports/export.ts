import { toCsv } from "./csv";

// Only the fields the file needs, so nothing else can slip into it.
export type ExportRow = {
  name: string;
  signIn: string | null;
  state: string;
  percent: number;
  completedLessons: number;
  requiredLessons: number;
  passedQuizzes: number;
  requiredQuizzes: number;
  enrolledAt: Date | string;
  completedAt: Date | string | null;
};

const STATE_LABEL: Record<string, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
};

// Dates are written as YYYY-MM-DD in UTC, which every spreadsheet sorts correctly.
const day = (v: Date | string | null) => (v ? new Date(v).toISOString().slice(0, 10) : "");

export const EXPORT_HEADER = [
  "Name",
  "Signs in with",
  "Status",
  "Progress percent",
  "Lessons completed",
  "Required lessons",
  "Quizzes passed",
  "Required quizzes",
  "Enrolled on",
  "Completed on",
];

export function reportCsv(rows: ExportRow[]): string {
  return toCsv(
    EXPORT_HEADER,
    rows.map((r) => [
      r.name,
      r.signIn,
      STATE_LABEL[r.state] ?? r.state,
      r.percent,
      r.completedLessons,
      r.requiredLessons,
      r.passedQuizzes,
      r.requiredQuizzes,
      day(r.enrolledAt),
      day(r.completedAt),
    ]),
  );
}