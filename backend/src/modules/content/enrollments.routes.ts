import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { audit } from "../../lib/audit";
import { db } from "../../lib/db";
import { requireRole } from "../auth/policy";
import { NOT_FOUND, findManageableCourse, parseId } from "./access";
import { enrollUsers } from "./enrollment.service";

const bulkBody = z.object({ userIds: z.array(z.uuid()).min(1).max(200) });
type Params = { courseId?: string; userId?: string };

export async function enrollmentRoutes(app: FastifyInstance) {
  const adminOnly = requireRole("admin");

  // Enrol many people at once. Only counts come back, never who exists elsewhere.
  app.post(
    "/courses/:courseId/enrollments/bulk",
    { preHandler: adminOnly, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const user = req.auth!.user;
      const course = await findManageableCourse(user, (req.params as Params).courseId);
      if (!course) return reply.code(404).send(NOT_FOUND);
      const body = bulkBody.safeParse(req.body);
      if (!body.success) {
        return reply.code(400).send({ error: "validation_failed", fields: z.flattenError(body.error).fieldErrors });
      }
      if (course.state === "archived") {
        return reply.code(409).send({
          error: "course_archived",
          message: "This course is archived, so people cannot be enrolled in it.",
        });
      }
      return enrollUsers(user.id, course, body.data.userIds);
    },
  );

  // Withdraws one person. Their progress and any certificate stay; they lose access to the course.
  app.post(
    "/courses/:courseId/enrollments/:userId/withdraw",
    { preHandler: adminOnly, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const user = req.auth!.user;
      const p = req.params as Params;
      const course = await findManageableCourse(user, p.courseId);
      const targetId = parseId(p.userId);
      const notEnrolled = { error: "not_found", message: "That person is not enrolled in this course." };
      if (!course || !targetId) return reply.code(404).send(course ? notEnrolled : NOT_FOUND);

      const changed = await db.enrollment.updateMany({
        where: { courseId: course.id, userId: targetId, status: "active" },
        data: { status: "withdrawn" },
      });
      if (changed.count === 0) return reply.code(404).send(notEnrolled);
      await audit({
        actorId: user.id,
        action: "enrollment.withdrawn",
        entityType: "course",
        entityId: course.id,
        metadata: { userId: targetId },
      });
      return { withdrawn: true };
    },
  );
}