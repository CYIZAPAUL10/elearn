import type { FastifyInstance } from "fastify";
import { db } from "../../lib/db";
import { requireAuth } from "../auth/auth.plugin";
import { NOT_FOUND, parseId } from "../content/access";
import { env } from "../../config/env";
import { mediaUrl } from "../media/cloudinary";
import { coverUrlsFor } from "../media/cover";
import { queueCertificateIfComplete } from "../certificates/issue";
import { isComplete, loadCompletion } from "../certificates/completion";

type Params = { courseId?: string; lessonId?: string };
type Status = "not_started" | "in_progress" | "complete";
type QuizStatus = "not_started" | "in_progress" | "passed" | "not_passed";
type OutlineLesson = { id: string; title: string; required: boolean; estimatedMinutes: number | null; status: Status };
type OutlineQuiz = { title: string; required: boolean; status: QuizStatus };
type OutlineModule = {
  id: string;
  courseId: string;
  title: string;
  lessons: OutlineLesson[];
  quiz: OutlineQuiz | null;
};

// A learner can open a course only when it is published AND they are
// enrolled in it. Anything else is "not found", so nothing leaks.
export async function findEnrolledCourse(userId: string, courseId: unknown) {
  const id = parseId(courseId);
  if (!id) return null;
  return db.course.findFirst({
    where: { id, state: "published", enrollments: { some: { userId, status: "active" } } },
  });
}

// The outline of several courses in a few queries, however many courses there are.
async function outlines(courseIds: string[], userId: string): Promise<Map<string, OutlineModule[]>> {
  const result = new Map<string, OutlineModule[]>(courseIds.map((id) => [id, []]));
  if (courseIds.length === 0) return result;

  const modules = await db.module.findMany({
    where: { courseId: { in: courseIds }, deletedAt: null },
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
  const progress =
    lessonIds.length === 0
      ? []
      : await db.lessonProgress.findMany({
          where: { userId, lessonId: { in: lessonIds } },
          select: { lessonId: true, status: true },
        });
  const done = new Map(progress.map((p) => [p.lessonId, p.status as Status]));

  // Published quizzes that have questions, and how this learner is doing in them.
  const moduleIds = modules.map((m) => m.id);
  const quizzes =
    moduleIds.length === 0
      ? []
      : await db.quiz.findMany({
          where: { moduleId: { in: moduleIds }, deletedAt: null, publishedAt: { not: null }, questions: { some: {} } },
          select: { id: true, moduleId: true, title: true, required: true },
        });
  const attempts =
    quizzes.length === 0
      ? []
      : await db.quizAttempt.findMany({
          where: { userId, quizId: { in: quizzes.map((q) => q.id) } },
          select: { quizId: true, status: true, passed: true },
        });
  const quizByModule = new Map<string, OutlineQuiz>();
  for (const q of quizzes) {
    const mine = attempts.filter((a) => a.quizId === q.id);
    const status: QuizStatus = mine.some((a) => a.passed === true)
      ? "passed"
      : mine.some((a) => a.status === "in_progress")
        ? "in_progress"
        : mine.length > 0
          ? "not_passed"
          : "not_started";
    quizByModule.set(q.moduleId, { title: q.title, required: q.required, status });
  }

  for (const m of modules) {
    const quiz = quizByModule.get(m.id) ?? null;
    if (m.lessons.length === 0 && !quiz) continue;
    result.get(m.courseId)?.push({
      id: m.id,
      courseId: m.courseId,
      title: m.title,
      quiz,
      lessons: m.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        required: l.required,
        estimatedMinutes: l.estimatedMinutes,
        status: done.get(l.id) ?? "not_started",
      })),
    });
  }
  return result;
}

function summarize(mods: OutlineModule[]) {
  const lessons = mods.flatMap((m) => m.lessons);
  const required = lessons.filter((l) => l.required);
  const completed = required.filter((l) => l.status === "complete").length;
  const requiredQuizzes = mods.flatMap((m) => (m.quiz && m.quiz.required ? [m.quiz] : []));
  const passedQuizzes = requiredQuizzes.filter((q) => q.status === "passed").length;
  return {
    lessons,
    requiredLessons: required.length,
    completedRequired: completed,
    percent: required.length === 0 ? 0 : Math.round((completed / required.length) * 100),
    complete: isComplete({
      requiredLessons: required.length,
      completedLessons: completed,
      requiredQuizzes: requiredQuizzes.length,
      passedQuizzes,
    }),
  };
}

const publicModules = (mods: OutlineModule[]) =>
  mods.map((m) => ({ id: m.id, title: m.title, lessons: m.lessons, quiz: m.quiz }));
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
    const byCourse = await outlines(enrollments.map((e) => e.courseId), user.id);

    const covers = await coverUrlsFor(enrollments.map((e) => e.course));
    const courses = enrollments.map((e) => {
      const s = summarize(byCourse.get(e.courseId) ?? []);
      const next =
        s.lessons.find((l) => l.status === "in_progress") ??
        s.lessons.find((l) => l.status === "not_started") ??
        null;
      return {
        id: e.course.id,
        title: e.course.title,
        description: e.course.description,
        totalLessons: s.lessons.length,
        requiredLessons: s.requiredLessons,
        completedRequired: s.completedRequired,
        percent: s.percent,
        complete: s.complete,
        continueLessonId: next?.id ?? null,
        coverUrl: covers.get(e.course.id) ?? null,
      };
    });
    return { courses };
  });

  app.get("/me/courses/:courseId", { preHandler: requireAuth }, async (req, reply) => {
    const user = req.auth!.user;
    const course = await findEnrolledCourse(user.id, (req.params as Params).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);

    const [byCourse, cert] = await Promise.all([
      outlines([course.id], user.id),
      db.certificate.findFirst({
        where: { userId: user.id, courseId: course.id, supersededAt: null },
        select: { id: true },
      }),
    ]);
    const mods = byCourse.get(course.id) ?? [];
    const s = summarize(mods);
    return {
      course: {
        id: course.id,
        title: course.title,
        description: course.description,
        learningOutcome: course.learningOutcome,
        estimatedMinutes: course.estimatedMinutes,
        coverUrl: (await coverUrlsFor([course])).get(course.id) ?? null,
      },
      modules: publicModules(mods),
      progress: { requiredLessons: s.requiredLessons, completedRequired: s.completedRequired, percent: s.percent },
      completion: { complete: s.complete, certificateId: cert?.id ?? null },
    };
  });

  // One lesson: the PUBLISHED copy only, its place in the course, and the course outline,
  // so the page needs one call and not two.
  app.get("/me/courses/:courseId/lessons/:lessonId", { preHandler: requireAuth }, async (req, reply) => {
    const user = req.auth!.user;
    const p = req.params as Params;
    const course = await findEnrolledCourse(user.id, p.courseId);
    const lessonId = parseId(p.lessonId);
    if (!course || !lessonId) return reply.code(404).send(NOT_FOUND);

    const [byCourse, lesson] = await Promise.all([
      outlines([course.id], user.id),
      db.lesson.findFirst({
        where: { id: lessonId, deletedAt: null, publishedAt: { not: null } },
        select: { id: true, title: true, publishedBody: true },
      }),
    ]);
    const mods = byCourse.get(course.id) ?? [];
    const flat = mods.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleTitle: m.title })));
    const index = flat.findIndex((l) => l.id === lessonId);
    if (index === -1 || !lesson || !lesson.publishedBody) return reply.code(404).send(NOT_FOUND);

    // Opening a lesson marks it as started, and never moves a finished one back.
    await db.lessonProgress.upsert({
      where: { userId_lessonId: { userId: user.id, lessonId } },
      create: { userId: user.id, lessonId, status: "in_progress" },
      update: { lastVisitedAt: new Date() },
    });
        // Image addresses for the images this lesson uses. Only assets of this course that are ready.
    const ids = new Set<string>();
    const walk = (n: unknown) => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (n && typeof n === "object") {
        const o = n as Record<string, unknown>;
        if (o.type === "image" && typeof (o.attrs as Record<string, unknown> | undefined)?.assetId === "string") {
          ids.add((o.attrs as { assetId: string }).assetId);
        }
        Object.values(o).forEach(walk);
      }
    };
    walk(lesson.publishedBody);
    const assets = ids.size
      ? await db.mediaAsset.findMany({
          where: { id: { in: [...ids] }, courseId: course.id, kind: "image", status: "ready" },
        })
      : [];
    const images: Record<string, string> = {};
    if (env.CLOUDINARY_CLOUD_NAME) {
      for (const a of assets) images[a.id] = mediaUrl(env.CLOUDINARY_CLOUD_NAME, "image", a.publicId, a.format);
    }
    // Videos used by this lesson: address, transcript and visual description. Only ready videos of this course.
    const videoIds = new Set<string>();
    const walkVideos = (n: unknown) => {
      if (Array.isArray(n)) return n.forEach(walkVideos);
      if (n && typeof n === "object") {
        const o = n as Record<string, unknown>;
        const vid = (o.attrs as Record<string, unknown> | undefined)?.videoId;
        if (o.type === "video" && typeof vid === "string") videoIds.add(vid);
        Object.values(o).forEach(walkVideos);
      }
    };
    walkVideos(lesson.publishedBody);
    const videoRows = videoIds.size
      ? await db.mediaAsset.findMany({
          where: { id: { in: [...videoIds] }, courseId: course.id, kind: "video", status: "ready" },
        })
      : [];
    const videos: Record<
      string,
      { url: string; hasCaptions: boolean; transcript: string; visualDescription: string }
    > = {};
    if (env.CLOUDINARY_CLOUD_NAME) {
      for (const v of videoRows) {
        videos[v.id] = {
          url: mediaUrl(env.CLOUDINARY_CLOUD_NAME, "video", v.publicId, v.format),
          hasCaptions: (v.captions ?? "").trim() !== "",
          transcript: v.transcript ?? "",
          visualDescription: v.audioDescription === "text_alternative" ? (v.visualDescription ?? "") : "",
        };
      }
    }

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
      modules: publicModules(mods),
      images,
      videos,
      position: { number: index + 1, total: flat.length },
      previous: prev ? { id: prev.id, title: prev.title } : null,
      next: next ? { id: next.id, title: next.title } : null,
    };
  });

    // Completion. Idempotent: pressing it twice changes nothing.
  // { auto: true } is the 90% rule, accepted only for a lesson with exactly one video.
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
      select: { id: true, publishedBody: true },
    });
    if (!lesson) return reply.code(404).send(NOT_FOUND);

    const auto = (req.body as { auto?: unknown } | null | undefined)?.auto === true;
    if (auto) {
      let videos = 0;
      const count = (n: unknown): void => {
        if (Array.isArray(n)) return n.forEach(count);
        if (n && typeof n === "object") {
          const o = n as Record<string, unknown>;
          if (o.type === "video") videos += 1;
          Object.values(o).forEach(count);
        }
      };
      count(lesson.publishedBody);
      if (videos !== 1) return reply.code(400).send({ error: "no_single_video" });
    }

    const method = auto ? "auto" : "manual";
    const now = new Date();
    // Two plain statements, no transaction: create if missing, then finish it if it is not finished.
    await db.lessonProgress.createMany({
      data: [{ userId: user.id, lessonId, status: "complete", completedAt: now, completionMethod: method }],
      skipDuplicates: true,
    });
    await db.lessonProgress.updateMany({
      where: { userId: user.id, lessonId, status: { not: "complete" } },
      data: { status: "complete", completedAt: now, completionMethod: method },
    });
    void queueCertificateIfComplete(user.id, course.id);
    return { status: "complete" };
  });
}