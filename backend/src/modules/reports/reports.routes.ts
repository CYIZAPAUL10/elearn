import { audit } from "../../lib/audit";
import { reportCsv } from "./export";
import type { FastifyInstance } from "fastify";
import { requireRole } from "../auth/policy";
import { NOT_FOUND, findManageableCourse } from "../content/access";
import { buildRows, summarise, type LearnerRow } from "./calc";
import { loadFacts } from "./load";

// Only what a report needs: no internal ids beyond the person's, no roles, nothing sensitive.
const publicRow = (r: LearnerRow) => ({
  userId: r.userId,
  name: r.name,
  signIn: r.signIn,
  enrolledAt: r.enrolledAt,
  state: r.state,
  percent: r.percent,
  completedLessons: r.completedLessons,
  requiredLessons: r.requiredLessons,
  passedQuizzes: r.passedQuizzes,
  requiredQuizzes: r.requiredQuizzes,
  completedAt: r.completedAt,
});

export async function reportRoutes(app: FastifyInstance) {
  // One course: admins, and the instructor who created it.
  app.get(
    "/courses/:courseId/report",
    { preHandler: requireRole("instructor", "admin") },
    async (req, reply) => {
      const user = req.auth!.user;
      const course = await findManageableCourse(user, (req.params as { courseId?: string }).courseId);
      if (!course) return reply.code(404).send(NOT_FOUND);
      const { facts, truncated } = await loadFacts(course.organizationId, { courseId: course.id, limit: 500 });
      const rows = buildRows(facts).sort((a, b) => a.name.localeCompare(b.name));
      return {
        course: { id: course.id, title: course.title, state: course.state },
        summary: summarise(rows),
        learners: rows.map(publicRow),
        truncated,
      };
    },
  );
  // One course as a spreadsheet: admins only. Built and sent at once; no file is stored.
  app.get(
    "/courses/:courseId/report.csv",
    { preHandler: requireRole("admin"), config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const user = req.auth!.user;
      const course = await findManageableCourse(user, (req.params as { courseId?: string }).courseId);
      if (!course) return reply.code(404).send(NOT_FOUND);
      const { facts, truncated } = await loadFacts(course.organizationId, { courseId: course.id, limit: 5000 });
      if (truncated) return reply.code(409).send({ error: "too_many_people" });
      const rows = buildRows(facts).sort((a, b) => a.name.localeCompare(b.name));
      await audit({
        actorId: user.id,
        action: "report.exported",
        entityType: "course",
        entityId: course.id,
        metadata: { rows: rows.length },
      });
      return reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header("Content-Disposition", `attachment; filename="report-${course.id}.csv"`)
        .header("Cache-Control", "no-store")
        .send(reportCsv(rows));
    },
  );
  // All courses of the organisation: counts only.
  app.get("/orgs/current/reports/courses", { preHandler: requireRole("admin") }, async (req, reply) => {
    const orgId = req.auth!.user.organizationId;
    if (!orgId) return reply.code(403).send({ error: "forbidden" });
    const { facts, truncated } = await loadFacts(orgId);
    const rows = buildRows(facts);
    return {
      courses: facts.courses.map((c) => ({
        id: c.id,
        title: c.title,
        state: c.state,
        ...summarise(rows.filter((r) => r.courseId === c.id)),
      })),
      learnersEnrolled: new Set(rows.map((r) => r.userId)).size,
      truncated,
    };
  });
}