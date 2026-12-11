import { db } from "../../lib/db";
import type { Facts } from "./calc";

// A fixed number of queries, however many courses and people there are.
export async function loadFacts(
  organizationId: string,
  opts: { courseId?: string; limit?: number } = {},
): Promise<{ facts: Facts; truncated: boolean }> {
  const limit = opts.limit ?? 5000;
  const courses = await db.course.findMany({
    where: { organizationId, ...(opts.courseId ? { id: opts.courseId } : {}) },
    select: { id: true, title: true, state: true },
    orderBy: { title: "asc" },
  });
  const courseIds = courses.map((c) => c.id);

  const found =
    courseIds.length === 0
      ? []
      : await db.enrollment.findMany({
          where: { status: "active", courseId: { in: courseIds }, user: { organizationId } },
          orderBy: [{ enrolledAt: "asc" }, { id: "asc" }],
          take: limit + 1,
          include: { user: { select: { displayName: true, email: true, username: true } } },
        });
  const truncated = found.length > limit;
  const rows = found.slice(0, limit);
  const userIds = [...new Set(rows.map((r) => r.userId))];

  const lessons =
    courseIds.length === 0
      ? []
      : await db.lesson.findMany({
          where: {
            deletedAt: null,
            publishedAt: { not: null },
            module: { courseId: { in: courseIds }, deletedAt: null },
          },
          select: { id: true, required: true, module: { select: { courseId: true } } },
        });
  const quizzes =
    courseIds.length === 0
      ? []
      : await db.quiz.findMany({
          where: {
            deletedAt: null,
            publishedAt: { not: null },
            questions: { some: {} },
            module: { courseId: { in: courseIds }, deletedAt: null },
          },
          select: { id: true, required: true, module: { select: { courseId: true } } },
        });

  const progress =
    userIds.length === 0 || lessons.length === 0
      ? []
      : await db.lessonProgress.findMany({
          where: { userId: { in: userIds }, lessonId: { in: lessons.map((l) => l.id) } },
          select: { userId: true, lessonId: true, status: true },
        });
  const attempts =
    userIds.length === 0 || quizzes.length === 0
      ? []
      : await db.quizAttempt.findMany({
          where: { userId: { in: userIds }, quizId: { in: quizzes.map((q) => q.id) } },
          select: { userId: true, quizId: true, passed: true },
        });
  const certificates =
    rows.length === 0
      ? []
      : await db.certificate.findMany({
          where: { enrollmentId: { in: rows.map((r) => r.id) }, supersededAt: null },
          select: { enrollmentId: true, issuedAt: true },
        });

  return {
    truncated,
    facts: {
      courses,
      enrollments: rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        courseId: r.courseId,
        enrolledAt: r.enrolledAt,
        name: r.user.displayName,
        email: r.user.email,
        username: r.user.username,
      })),
      lessons: lessons.map((l) => ({ id: l.id, courseId: l.module.courseId, required: l.required })),
      quizzes: quizzes.map((q) => ({ id: q.id, courseId: q.module.courseId, required: q.required })),
      progress,
      attempts,
      certificates,
    },
  };
}