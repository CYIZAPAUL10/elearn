import type { FastifyInstance } from "fastify";
import { db } from "../../lib/db";
import { requireAuth } from "../auth/auth.plugin";
import { NOT_FOUND, parseId } from "../content/access";

type Params = { courseId?: string; lessonId?: string };

// A learner can open a course only when it is published AND they are
// enrolled in it. Anything else is "not found", so nothing leaks.
async function findEnrolledCourse(userId: string, courseId: unknown) {
  const id = parseId(courseId);
  if (!id) return null;
  return db.course.findFirst({
    where: {
      id,
      state: "published",
      enrollments: { some: { userId, status: "active" } },
    },
  });
}

async function outline(courseId: string, userId: string) {
  const modules = await db.module.findMany({
    where: { courseId, deletedAt: null },
    orderBy: { position: "asc" },
    include: {
      lessons: {
        // only lessons that have a published copy
        where: { deletedAt: null, publishedBody: { not: undefined }, publishedAt: { not: null } },
        orderBy: { position: "asc" },
        select: { id: true, title: true, required: true, estimatedMinutes: true },
      },
    },
  });
  const lessonIds = modules.flatMap((m) => m.lessons.map((l) => l.id));
  const progress = await db.lessonProgress.findMany({
    where: { userId, lessonId: { in: lessonIds } },
    select: { lessonId: true, status: true },
  });
  const done = new Map(progress.map((p) => [p.lessonId, p.status]));
  return modules
    .filter((m) => m.lessons.length > 0)
    .map((m) => ({
      id: m.id,
      title: m.title,
      lessons: m.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        required: l.required,
        estimatedMinutes: l.estimatedMinutes,
        status: done.get(l.id) ?? "not_started",
      })),
    }));
}

export async function learningRoutes(app: FastifyInstance) {
  // The learner's courses, with a progress count and where to continue.
  app.get("/me/courses", { preHandler: requireAuth }, async (req) => {
    const user = req.auth!.user;
    const enrollments = await db.enrollment.findMany({
      where: { userId: user.id, status: "active", course: { state: "published" } },
      include: { course: true },
      orderBy: { enrolledAt: "desc" },
      take: 100,
    });

    const courses = [];
    for (const e of enrollments) {
      const mods = await outline(e.courseId, user.id);
      const lessons = mods.flatMap((m) => m.lessons);
      const required = lessons.filter((l) => l.required);
      const completed = required.filter((l) => l.status === "complete").length;
      const next =
        lessons.find((l) => l.status === "in_progress") ??
        lessons.find((l) => l.status === "not_started") ??
        null;
      courses.push({
        id: e.course.id,
        title: e.course.title,
        description: e.course.description,
        totalLessons: lessons.length,
        requiredLessons: required.length,
        completedRequired: completed,
        percent: required.length === 0 ? 0 : Math.round((completed / required.length) * 100),
        continueLessonId: next?.id ?? null,
      });
    }
    return { courses };
  });

  app.get("/me/courses/:courseId", { preHandler: requireAuth }, async (req, reply) => {
    const user = req.auth!.user;
    const course = await findEnrolledCourse(user.id, (req.params as Params).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);

    const mods = await outline(course.id, user.id);
    const lessons = mods.flatMap((m) => m.lessons);
    const required = lessons.filter((l) => l.required);
    const completed = required.filter((l) => l.status === "complete").length;
    return {
      course: {
        id: course.id,
        title: course.title,
        description: course.description,
        learningOutcome: course.learningOutcome,
        estimatedMinutes: course.estimatedMinutes,
      },
      modules: mods,
      progress: {
        requiredLessons: required.length,
        completedRequired: completed,
        percent: required.length === 0 ? 0 : Math.round((completed / required.length) * 100),
      },
    };
  });

  // One lesson: the PUBLISHED copy only, plus its place in the course.
  app.get("/me/courses/:courseId/lessons/:lessonId", { preHandler: requireAuth }, async (req, reply) => {
    const user = req.auth!.user;
    const p = req.params as Params;
    const course = await findEnrolledCourse(user.id, p.courseId);
    const lessonId = parseId(p.lessonId);
    if (!course || !lessonId) return reply.code(404).send(NOT_FOUND);

    const mods = await outline(course.id, user.id);
    const flat = mods.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleTitle: m.title })));
    const index = flat.findIndex((l) => l.id === lessonId);
    if (index === -1) return reply.code(404).send(NOT_FOUND);

    const lesson = await db.lesson.findFirst({
      where: { id: lessonId, deletedAt: null, publishedAt: { not: null } },
      select: { id: true, title: true, publishedBody: true, estimatedMinutes: true },
    });
    if (!lesson || !lesson.publishedBody) return reply.code(404).send(NOT_FOUND);

    // Opening a lesson marks it as started, and never moves a finished one back.
    await db.lessonProgress.upsert({
      where: { userId_lessonId: { userId: user.id, lessonId } },
      create: { userId: user.id, lessonId, status: "in_progress" },
      update: { lastVisitedAt: new Date() },
    });

    const prev = flat[index - 1];
    const next = flat[index + 1];
    return {
      course: { id: course.id, title: course.title },
      lesson: {
        id: lesson.id,
        title: lesson.title,
        body: lesson.publishedBody,
        moduleTitle: flat[index].moduleTitle,
        status: flat[index].status === "complete" ? "complete" : "in_progress",
      },
      position: { number: index + 1, total: flat.length },
      previous: prev ? { id: prev.id, title: prev.title } : null,
      next: next ? { id: next.id, title: next.title } : null,
    };
  });

  // Manual completion. Idempotent: pressing it twice changes nothing.
  app.post("/me/courses/:courseId/lessons/:lessonId/complete", { preHandler: requireAuth }, async (req, reply) => {
    const user = req.auth!.user;
    const p = req.params as Params;
    const course = await findEnrolledCourse(user.id, p.courseId);
    const lessonId = parseId(p.lessonId);
    if (!course || !lessonId) return reply.code(404).send(NOT_FOUND);

    const lesson = await db.lesson.findFirst({
      where: {
        id: lessonId,
        deletedAt: null,
        publishedAt: { not: null },
        module: { courseId: course.id, deletedAt: null },
      },
      select: { id: true },
    });
    if (!lesson) return reply.code(404).send(NOT_FOUND);

    const now = new Date();
    const row = await db.lessonProgress.upsert({
      where: { userId_lessonId: { userId: user.id, lessonId } },
      create: {
        userId: user.id, lessonId, status: "complete",
        completedAt: now, completionMethod: "manual",
      },
      update: {},
    });
    if (row.status !== "complete") {
      await db.lessonProgress.update({
        where: { id: row.id },
        data: { status: "complete", completedAt: now, completionMethod: "manual" },
      });
    }
    return { status: "complete" };
  });
}