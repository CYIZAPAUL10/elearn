import { db } from "../../lib/db";

export type CompletionCounts = {
  requiredLessons: number;
  completedLessons: number;
  requiredQuizzes: number;
  passedQuizzes: number;
};

// Complete when everything required is done. A course with nothing required never completes.
export function isComplete(c: CompletionCounts): boolean {
  return (
    c.requiredLessons + c.requiredQuizzes > 0 &&
    c.completedLessons >= c.requiredLessons &&
    c.passedQuizzes >= c.requiredQuizzes
  );
}

export async function loadCompletion(userId: string, courseId: string) {
  const lessons = await db.lesson.findMany({
    where: { deletedAt: null, publishedAt: { not: null }, required: true, module: { courseId, deletedAt: null } },
    select: { id: true },
  });
  const completedLessons = lessons.length
    ? await db.lessonProgress.count({
        where: { userId, status: "complete", lessonId: { in: lessons.map((l) => l.id) } },
      })
    : 0;

  const quizzes = await db.quiz.findMany({
    where: {
      deletedAt: null,
      publishedAt: { not: null },
      required: true,
      questions: { some: {} },
      module: { courseId, deletedAt: null },
    },
    select: { id: true },
  });
  const passedQuizzes = quizzes.length
    ? (
        await db.quizAttempt.findMany({
          where: { userId, passed: true, quizId: { in: quizzes.map((q) => q.id) } },
          select: { quizId: true },
          distinct: ["quizId"],
        })
      ).length
    : 0;

  const counts: CompletionCounts = {
    requiredLessons: lessons.length,
    completedLessons,
    requiredQuizzes: quizzes.length,
    passedQuizzes,
  };
  return { ...counts, complete: isComplete(counts) };
}