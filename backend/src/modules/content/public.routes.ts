import type { FastifyInstance } from "fastify";
import { db } from "../../lib/db";
import { NOT_FOUND, parseId } from "./access";
// Public, read-only summaries of PUBLISHED courses, for the home page.
// Only fields meant for everyone leave the server: no lesson content, no people.
const FEATURED = 3;
const publishedLessons = () => ({ deletedAt: null, publishedAt: { not: null } });
export async function publicCourseRoutes(app: FastifyInstance) {
  app.get("/public/courses", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req, reply) => {
    const all = (req.query as { all?: string }).all === "true";
    const courses = await db.course.findMany({
      where: { state: "published" },
      orderBy: { publishedAt: "desc" },
      take: all ? 100 : FEATURED,
      select: {
        id: true,
        title: true,
        description: true,
        estimatedMinutes: true,
        organization: { select: { name: true } },
      },
    });
    const modules =
      courses.length === 0
        ? []
        : await db.module.findMany({
            where: { courseId: { in: courses.map((c) => c.id) }, deletedAt: null },
            select: { courseId: true, _count: { select: { lessons: { where: publishedLessons() } } } },
          });
    const totals = new Map<string, number>();
    for (const m of modules) totals.set(m.courseId, (totals.get(m.courseId) ?? 0) + m._count.lessons);
    reply.header("cache-control", "public, max-age=60");
    return { courses: courses.map(({ organization, ...c }) => ({ ...c, organizationName: organization.name, lessonCount: totals.get(c.id) ?? 0 })) };
  });
  app.get("/public/courses/:courseId", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req, reply) => {
    const id = parseId((req.params as { courseId?: string }).courseId);
    if (!id) return reply.code(404).send(NOT_FOUND);
    const course = await db.course.findFirst({
      where: { id, state: "published" },
      select: {
        id: true,
        title: true,
        description: true,
        learningOutcome: true,
        estimatedMinutes: true,
        organization: { select: { name: true } },
      },
    });
    if (!course) return reply.code(404).send(NOT_FOUND);
    const modules = await db.module.findMany({
      where: { courseId: course.id, deletedAt: null },
      orderBy: { position: "asc" },
      select: { title: true, _count: { select: { lessons: { where: publishedLessons() } } } },
    });
    const shown = modules
      .filter((m) => m._count.lessons > 0)
      .map((m) => ({ title: m.title, lessonCount: m._count.lessons }));
    reply.header("cache-control", "public, max-age=60");
    return {
      course: {
        id: course.id,
        title: course.title,
        description: course.description,
        learningOutcome: course.learningOutcome,
        estimatedMinutes: course.estimatedMinutes,
        organizationName: course.organization.name,
      },
      modules: shown,
      lessonCount: shown.reduce((sum, m) => sum + m.lessonCount, 0),
    };
  });
}