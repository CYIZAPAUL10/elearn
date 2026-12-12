import type { CourseState } from "./studio-types";

export type ReportState = "not_started" | "in_progress" | "completed";

export type Summary = { enrolled: number; notStarted: number; inProgress: number; completed: number };

export type LearnerRow = {
  userId: string;
  name: string;
  signIn: string | null;
  enrolledAt: string;
  state: ReportState;
  percent: number;
  completedLessons: number;
  requiredLessons: number;
  passedQuizzes: number;
  requiredQuizzes: number;
  completedAt: string | null;
};

export type CourseReport = {
  course: { id: string; title: string; state: CourseState };
  summary: Summary;
  learners: LearnerRow[];
  truncated: boolean;
};

export type OrgReport = {
  courses: ({ id: string; title: string; state: CourseState } & Summary)[];
  learnersEnrolled: number;
  truncated: boolean;
};

export const REPORT_STATE_LABEL: Record<ReportState, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
};

export type SortKey = "name" | "state" | "percent" | "enrolledAt" | "completedAt";
export type SortDir = "asc" | "desc";

const STATE_ORDER: Record<ReportState, number> = { not_started: 0, in_progress: 1, completed: 2 };

// Dates are shown in UTC so everyone sees the same day.
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));
}

// Returns a new list. Ties are broken by name. Blank completion dates always sort last, either way round.
export function sortLearners(rows: LearnerRow[], key: SortKey, dir: SortDir): LearnerRow[] {
  const sign = dir === "asc" ? 1 : -1;
  const byName = (a: LearnerRow, b: LearnerRow) => a.name.localeCompare(b.name);
  return [...rows].sort((a, b) => {
    let c = 0;
    if (key === "name") c = byName(a, b) * sign;
    else if (key === "state") c = (STATE_ORDER[a.state] - STATE_ORDER[b.state]) * sign;
    else if (key === "percent") c = (a.percent - b.percent) * sign;
    else if (key === "enrolledAt") c = (Date.parse(a.enrolledAt) - Date.parse(b.enrolledAt)) * sign;
    else {
      if (a.completedAt === null && b.completedAt === null) c = 0;
      else if (a.completedAt === null) return 1;
      else if (b.completedAt === null) return -1;
      else c = (Date.parse(a.completedAt) - Date.parse(b.completedAt)) * sign;
    }
    return c !== 0 ? c : byName(a, b);
  });
}