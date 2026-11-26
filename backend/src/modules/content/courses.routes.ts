import type { FastifyInstance } from "fastify";
import type { Course, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "../../lib/db";
import { audit } from "../../lib/audit";
import { requireRole } from "../auth/policy";
import { NOT_FOUND, findManageableCourse, parseId } from "./access";
import { evaluateCourse } from "./publish.service";
import { loadVideoInfo } from "../media/video";

const staff = requireRole("instructor", "admin");
const adminOnly = requireRole("admin");

const f = {
  title: z.string().trim().min(1, "Enter a title.").max(200),
  description: z.string().trim().max(1000),
  learningOutcome: z.string().trim().max(1000),
  estimatedMinutes: z.number().int().min(1).max(10000).nullable(),
};
const createBody = z.object({
  title: f.title,
  description: f.description.optional(),
  learningOutcome: f.learningOutcome.optional(),
  estimatedMinutes: f.estimatedMinutes.optional(),
});
const updateBody = z
  .object({
    title: f.title.optional(),
    description: f.description.optional(),
    learningOutcome: f.learningOutcome.optional(),
    estimatedMinutes: f.estimatedMinutes.optional(),
  })
  .refine((d) => Object.values(d).some((v) => v !== undefined), "Nothing to update.");
const publishBody = z.object({ acknowledgeWarnings: z.boolean().optional() });
const enrollBody = z.object({ userId: z.uuid() });

type Params = { courseId?: string };

// Only these fields leave the server (security gate area 6).
function courseDto(c: Course) {
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    learningOutcome: c.learningOutcome,
    estimatedMinutes: c.estimatedMinutes,
    state: c.state,
    publishedAt: c.publishedAt,
    publishVersion: c.publishVersion,
    createdBy: c.createdBy,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

export async function courseRoutes(app: FastifyInstance) {
  app.post("/courses", { preHandler: staff }, async (req, reply) => {
    const user = req.auth!.user;
    if (!user.organizationId) {
      return reply.code(403).send({ error: "forbidden", message: "You do not belong to an organisation." });
    }
    const parsed = createBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "validation_failed", fields: z.flattenError(parsed.error).fieldErrors });
    }
    const d = parsed.data;
    const course = await db.course.create({
      data: {
        organizationId: user.organizationId,
        title: d.title,
        description: d.description ?? "",
        learningOutcome: d.learningOutcome ?? "",
        estimatedMinutes: d.estimatedMinutes ?? null,
        createdBy: user.id,
      },
    });
    await audit({ actorId: user.id, action: "course.created", entityType: "course", entityId: course.id });
    return reply.code(201).send({ course: courseDto(course) });
  });

  app.get("/courses", { preHandler: staff }, async (req, reply) => {
    const user = req.auth!.user;
    if (!user.organizationId) return reply.code(403).send({ error: "forbidden" });
    const courses = await db.course.findMany({
      where: {
        organizationId: user.organizationId,
        ...(user.roles.includes("admin") ? {} : { createdBy: user.id }),
      },
      orderBy: { updatedAt: "desc" },
      take: 200,
    });
    return { courses: courses.map(courseDto) };
  });

  app.get("/courses/:courseId", { preHandler: staff }, async (req, reply) => {
    const course = await findManageableCourse(req.auth!.user, (req.params as Params).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);

    const modules = await db.module.findMany({
      where: { courseId: course.id, deletedAt: null },
      orderBy: { position: "asc" },
      include: {
        lessons: {
          where: { deletedAt: null },
          orderBy: { position: "asc" },
          select: {
            id: true, title: true, type: true, position: true, version: true,
            required: true, publishedAt: true, publishedVersion: true,
          },
        },
      },
    });
    return {
      course: courseDto(course),
      modules: modules.map((m) => ({
        id: m.id,
        title: m.title,
        position: m.position,
        lessons: m.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          type: l.type,
          position: l.position,
          version: l.version,
          required: l.required,
          publishedAt: l.publishedAt,
          hasUnpublishedChanges: l.publishedVersion !== l.version,
        })),
      })),
    };
  });

  app.patch("/courses/:courseId", { preHandler: staff }, async (req, reply) => {
    const course = await findManageableCourse(req.auth!.user, (req.params as Params).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const parsed = updateBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "validation_failed",
        message: "Check the course details.",
        fields: z.flattenError(parsed.error).fieldErrors,
      });
    }
    const updated = await db.course.update({ where: { id: course.id }, data: parsed.data });
    return { course: courseDto(updated) };
  });

  app.post("/courses/:courseId/publish", { preHandler: staff }, async (req, reply) => {
    const user = req.auth!.user;
    const course = await findManageableCourse(user, (req.params as Params).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const parsed = publishBody.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: "validation_failed" });

    const modules = await db.module.findMany({
      where: { courseId: course.id, deletedAt: null },
      orderBy: { position: "asc" },
      include: {
        lessons: { where: { deletedAt: null, type: "text" }, orderBy: { position: "asc" } },
      },
    });
    const flat = modules.flatMap((m) =>
      m.lessons.map((l) => ({ id: l.id, title: l.title, moduleTitle: m.title, body: l.body, version: l.version })),
    );
    const report = evaluateCourse({
      learningOutcome: course.learningOutcome,
      lessons: flat,
      videos: await loadVideoInfo(db, course.id),
    });
    const details = { courseIssues: report.courseIssues, lessons: report.lessons };

    if (report.blocking) {
      return reply.code(422).send({
        error: "publish_blocked",
        message: "Fix the problems below before publishing.",
        ...details,
      });
    }
    if (report.needsAcknowledgment && !parsed.data.acknowledgeWarnings) {
      return reply.code(409).send({
        error: "warnings_need_acknowledgment",
        message: "Read the warnings below. You can publish anyway after you confirm you have read them.",
        ...details,
      });
    }

    // Publishes exactly the content that was checked.
    const now = new Date();
    await db.$transaction([
      ...flat.map((l) =>
        db.lesson.update({
          where: { id: l.id },
          data: {
            publishedBody: report.docs[l.id] as unknown as Prisma.InputJsonValue,
            publishedVersion: l.version,
            publishedAt: now,
          },
        }),
      ),
      db.course.update({
        where: { id: course.id },
        data: { state: "published", publishedAt: now, publishVersion: { increment: 1 } },
      }),
    ]);
    await audit({
      actorId: user.id,
      action: "course.published",
      entityType: "course",
      entityId: course.id,
      metadata: {
        publishVersion: course.publishVersion + 1,
        acknowledgedWarnings: report.lessons.flatMap((l) =>
          l.issues
            .filter((i) => i.severity === "warning")
            .map((i) => ({ lessonId: l.lessonId, rule: i.rule })),
        ),
      },
    });
    return { published: true, publishVersion: course.publishVersion + 1, ...details };
  });

  app.post("/courses/:courseId/archive", { preHandler: staff }, async (req, reply) => {
    const course = await findManageableCourse(req.auth!.user, (req.params as Params).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const updated = await db.course.update({ where: { id: course.id }, data: { state: "archived" } });
    await audit({ actorId: req.auth!.user.id, action: "course.archived", entityType: "course", entityId: course.id });
    return { course: courseDto(updated) };
  });

  // ---- Enrolment (admins only) ----
  app.post("/courses/:courseId/enrollments", { preHandler: adminOnly }, async (req, reply) => {
    const user = req.auth!.user;
    const course = await findManageableCourse(user, (req.params as Params).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const parsed = enrollBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "validation_failed", fields: z.flattenError(parsed.error).fieldErrors });
    }
    const member = await db.user.findFirst({
      where: { id: parsed.data.userId, organizationId: course.organizationId, status: "active" },
      select: { id: true },
    });
    if (!member) {
      return reply.code(404).send({ error: "not_found", message: "That person is not a member of your organisation." });
    }
    const existing = await db.enrollment.findUnique({
      where: { userId_courseId: { userId: member.id, courseId: course.id } },
    });
    if (existing) return reply.code(200).send({ enrollment: { id: existing.id, status: existing.status } });

    const created = await db.enrollment.create({
      data: { userId: member.id, courseId: course.id, enrolledBy: user.id },
    });
    await audit({
      actorId: user.id,
      action: "enrollment.created",
      entityType: "course",
      entityId: course.id,
      metadata: { userId: member.id },
    });
    return reply.code(201).send({ enrollment: { id: created.id, status: created.status } });
  });

  app.get("/courses/:courseId/enrollments", { preHandler: adminOnly }, async (req, reply) => {
    const course = await findManageableCourse(req.auth!.user, (req.params as Params).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const rows = await db.enrollment.findMany({
      where: { courseId: course.id },
      orderBy: { enrolledAt: "desc" },
      take: 500,
      include: { user: { select: { id: true, displayName: true, email: true, username: true } } },
    });
    return {
      enrollments: rows.map((e) => ({
        id: e.id,
        status: e.status,
        enrolledAt: e.enrolledAt,
        user: e.user,
      })),
    };
  });

  void parseId; // shared helper, imported for symmetry with the structure routes
}