import { isComplete } from "../certificates/completion";

export type ReportState = "not_started" | "in_progress" | "completed";

export type Facts = {
  courses: { id: string; title: string; state: string }[];
  // active enrolments only
  enrollments: {
    id: string;
    userId: string;
    courseId: string;
    enrolledAt: Date;
    name: string;
    email: string | null;
    username: string | null;
  }[];
  // published, not deleted
  lessons: { id: string; courseId: string; required: boolean }[];
  // published, not deleted, with questions
  quizzes: { id: string; courseId: string; required: boolean }[];
  progress: { userId: string; lessonId: string; status: string }[];
  attempts: { userId: string; quizId: string; passed: boolean | null }[];
  certificates: { enrollmentId: string; issuedAt: Date }[];
};

export type LearnerRow = {
  enrollmentId: string;
  userId: string;
  courseId: string;
  name: string;
  signIn: string | null;
  enrolledAt: Date;
  state: ReportState;
  percent: number;
  completedLessons: number;
  requiredLessons: number;
  passedQuizzes: number;
  requiredQuizzes: number;
  completedAt: Date | null;
};

export type Summary = { enrolled: number; notStarted: number; inProgress: number; completed: number };

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

export function buildRows(f: Facts): LearnerRow[] {
  const lessonsByCourse = groupBy(f.lessons, (l) => l.courseId);
  const quizzesByCourse = groupBy(f.quizzes, (q) => q.courseId);
  const progressByUser = new Map<string, Map<string, string>>();
  for (const p of f.progress) {
    const m = progressByUser.get(p.userId) ?? new Map<string, string>();
    m.set(p.lessonId, p.status);
    progressByUser.set(p.userId, m);
  }
  // a quiz counts as passed when any attempt of it was passed
  const attemptsByUser = new Map<string, Map<string, boolean>>();
  for (const a of f.attempts) {
    const m = attemptsByUser.get(a.userId) ?? new Map<string, boolean>();
    m.set(a.quizId, (m.get(a.quizId) ?? false) || a.passed === true);
    attemptsByUser.set(a.userId, m);
  }
  const certificateDate = new Map(f.certificates.map((c) => [c.enrollmentId, c.issuedAt]));

  return f.enrollments.map((e) => {
    const lessons = lessonsByCourse.get(e.courseId) ?? [];
    const quizzes = quizzesByCourse.get(e.courseId) ?? [];
    const progress = progressByUser.get(e.userId) ?? new Map<string, string>();
    const attempts = attemptsByUser.get(e.userId) ?? new Map<string, boolean>();

    const requiredLessons = lessons.filter((l) => l.required);
    const requiredQuizzes = quizzes.filter((q) => q.required);
    const completedLessons = requiredLessons.filter((l) => progress.get(l.id) === "complete").length;
    const passedQuizzes = requiredQuizzes.filter((q) => attempts.get(q.id) === true).length;
    const started = lessons.some((l) => progress.has(l.id)) || quizzes.some((q) => attempts.has(q.id));

    const counts = {
      requiredLessons: requiredLessons.length,
      completedLessons,
      requiredQuizzes: requiredQuizzes.length,
      passedQuizzes,
    };
    const state: ReportState = isComplete(counts) ? "completed" : started ? "in_progress" : "not_started";
    const total = counts.requiredLessons + counts.requiredQuizzes;

    return {
      enrollmentId: e.id,
      userId: e.userId,
      courseId: e.courseId,
      name: e.name,
      signIn: e.email ?? e.username,
      enrolledAt: e.enrolledAt,
      state,
      percent: total > 0 ? Math.round((100 * (completedLessons + passedQuizzes)) / total) : 0,
      completedLessons,
      requiredLessons: counts.requiredLessons,
      passedQuizzes,
      requiredQuizzes: counts.requiredQuizzes,
      completedAt: state === "completed" ? (certificateDate.get(e.id) ?? null) : null,
    };
  });
}

export function summarise(rows: { state: ReportState }[]): Summary {
  const count = (s: ReportState) => rows.filter((r) => r.state === s).length;
  return {
    enrolled: rows.length,
    notStarted: count("not_started"),
    inProgress: count("in_progress"),
    completed: count("completed"),
  };
}