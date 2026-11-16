export type Severity = "error" | "warning" | "advisory";

export type Issue = {
  rule: string;
  severity: Severity;
  location: number[];
  message: string;
  fix: string;
};
export type LessonReport = {
  lessonId: string;
  lessonTitle: string;
  moduleTitle: string;
  issues: Issue[];
};
export type PublishReport = { courseIssues: Issue[]; lessons: LessonReport[] };

// The word is always shown, so severity never depends on colour.
export const SEVERITY_LABEL: Record<Severity, string> = {
  error: "Problem",
  warning: "Warning",
  advisory: "Advice",
};

export function describeLocation(location: number[]): string {
  if (location.length === 0) return "The whole lesson";
  return `Item ${location[0] + 1} in the lesson`;
}

// Keeps only the issues of one severity, and drops groups that become empty.
export function filterBySeverity(report: PublishReport, severity: Severity): PublishReport {
  return {
    courseIssues: report.courseIssues.filter((i) => i.severity === severity),
    lessons: report.lessons
      .map((l) => ({ ...l, issues: l.issues.filter((i) => i.severity === severity) }))
      .filter((l) => l.issues.length > 0),
  };
}

export function countBySeverity(report: PublishReport): Record<Severity, number> {
  const counts: Record<Severity, number> = { error: 0, warning: 0, advisory: 0 };
  for (const i of [...report.courseIssues, ...report.lessons.flatMap((l) => l.issues)]) {
    counts[i.severity] += 1;
  }
  return counts;
}