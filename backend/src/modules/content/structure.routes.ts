import type { FastifyInstance } from "fastify";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "../../lib/db";
import { audit } from "../../lib/audit";
import { requireRole } from "../auth/policy";
import { NOT_FOUND, findLesson, findManageableCourse, findModule } from "./access";
import { canPublish, checkDocument, type Issue } from "./checker";
import { POSITION_STEP, planMove, positionBetween } from "./position";
import { validateDocument } from "./schema";
import { loadVideoInfo } from "../media/video";

export const staff = requireRole("instructor", "admin");
const MAX_REVISIONS = 50;

type Params = { courseId?: string; moduleId?: string; lessonId?: string };

const title = z.string().trim().min(1, "Enter a title.").max(200);
const moduleBody = z.object({ title });
const moveBody = z.object({ direction: z.enum(["up", "down"]) });
const createLessonBody = z.object({
  title,
  type: z.enum(["text", "video", "quiz", "file"]).optional(),
});
const saveLessonBody = z
  .object({
    version: z.number().int().min(1),
    title: title.optional(),
    body: z.unknown().optional(),
  })
  .refine((d) => d.title !== undefined || d.body !== undefined, "Nothing to save.");

const emptyDoc = { type: "doc", content: [] };

function badBody(error: z.ZodError) {
  return { error: "validation_failed", fields: z.flattenError(error).fieldErrors };
}

export async function structureRoutes(app: FastifyInstance) {
  // ---------- Modules ----------
  app.post("/courses/:courseId/modules", { preHandler: staff }, async (req, reply) => {
    const course = await findManageableCourse(req.auth!.user, (req.params as Params).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const parsed = moduleBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send(badBody(parsed.error));

    const last = await db.module.findFirst({
      where: { courseId: course.id, deletedAt: null },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const created = await db.module.create({
      data: {
        courseId: course.id,
        title: parsed.data.title,
        position: positionBetween(last?.position ?? null, null),
      },
    });
    return reply.code(201).send({ module: { id: created.id, title: created.title, position: created.position } });
  });

  app.patch("/courses/:courseId/modules/:moduleId", { preHandler: staff }, async (req, reply) => {
    const p = req.params as Params;
    const course = await findManageableCourse(req.auth!.user, p.courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const mod = await findModule(course.id, p.moduleId);
    if (!mod) return reply.code(404).send(NOT_FOUND);
    const parsed = moduleBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send(badBody(parsed.error));
    const updated = await db.module.update({ where: { id: mod.id }, data: { title: parsed.data.title } });
    return { module: { id: updated.id, title: updated.title, position: updated.position } };
  });

  app.post("/courses/:courseId/modules/:moduleId/move", { preHandler: staff }, async (req, reply) => {
    const p = req.params as Params;
    const course = await findManageableCourse(req.auth!.user, p.courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const mod = await findModule(course.id, p.moduleId);
    if (!mod) return reply.code(404).send(NOT_FOUND);
    const parsed = moveBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send(badBody(parsed.error));

    const siblings = await db.module.findMany({
      where: { courseId: course.id, deletedAt: null },
      select: { id: true, position: true },
    });
    const plan = planMove(siblings, mod.id, parsed.data.direction);
    if (plan.kind === "single") {
      await db.module.update({ where: { id: plan.id }, data: { position: plan.position } });
    } else if (plan.kind === "renumber") {
      await db.$transaction(
        plan.order.map((id, i) =>
          db.module.update({ where: { id }, data: { position: (i + 1) * POSITION_STEP } }),
        ),
      );
    }
    return { moved: plan.kind !== "none" };
  });

  app.delete("/courses/:courseId/modules/:moduleId", { preHandler: staff }, async (req, reply) => {
    const p = req.params as Params;
    const user = req.auth!.user;
    const course = await findManageableCourse(user, p.courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const mod = await findModule(course.id, p.moduleId);
    if (!mod) return reply.code(404).send(NOT_FOUND);

    const publishedLessons = await db.lesson.count({
      where: { moduleId: mod.id, deletedAt: null, publishedAt: { not: null } },
    });
    const confirmed = (req.query as { confirm?: string }).confirm === "1";
    if (publishedLessons > 0 && !confirmed) {
      return reply.code(409).send({
        error: "needs_confirmation",
        message: `This module has ${publishedLessons} published lesson${publishedLessons === 1 ? "" : "s"}. Deleting it removes the lessons for learners, and their progress in them will no longer count. Confirm to delete it anyway.`,
      });
    }
    const now = new Date();
    await db.$transaction([
      db.lesson.updateMany({ where: { moduleId: mod.id, deletedAt: null }, data: { deletedAt: now } }),
      db.module.update({ where: { id: mod.id }, data: { deletedAt: now } }),
    ]);
    await audit({
      actorId: user.id,
      action: "module.deleted",
      entityType: "module",
      entityId: mod.id,
      metadata: { courseId: course.id, publishedLessons },
    });
    return reply.code(204).send();
  });

  // ---------- Lessons ----------
  app.post("/courses/:courseId/modules/:moduleId/lessons", { preHandler: staff }, async (req, reply) => {
    const p = req.params as Params;
    const course = await findManageableCourse(req.auth!.user, p.courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const mod = await findModule(course.id, p.moduleId);
    if (!mod) return reply.code(404).send(NOT_FOUND);
    const parsed = createLessonBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send(badBody(parsed.error));
    if (parsed.data.type !== undefined && parsed.data.type !== "text") {
      return reply.code(400).send({
        error: "validation_failed",
        fields: { type: ["Only text lessons can be created for now. Video, quiz and file lessons are coming."] },
      });
    }

    const last = await db.lesson.findFirst({
      where: { moduleId: mod.id, deletedAt: null },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const created = await db.lesson.create({
      data: {
        moduleId: mod.id,
        title: parsed.data.title,
        position: positionBetween(last?.position ?? null, null),
        body: emptyDoc as Prisma.InputJsonValue,
      },
    });
    return reply.code(201).send({
      lesson: { id: created.id, title: created.title, type: created.type, version: created.version },
    });
  });

  app.get("/courses/:courseId/lessons/:lessonId", { preHandler: staff }, async (req, reply) => {
    const p = req.params as Params;
    const course = await findManageableCourse(req.auth!.user, p.courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const lesson = await findLesson(course.id, p.lessonId);
    if (!lesson) return reply.code(404).send(NOT_FOUND);
    return {
      lesson: {
        id: lesson.id,
        moduleId: lesson.moduleId,
        title: lesson.title,
        type: lesson.type,
        version: lesson.version,
        body: lesson.body,
        required: lesson.required,
        publishedAt: lesson.publishedAt,
        hasUnpublishedChanges: lesson.publishedVersion !== lesson.version,
      },
    };
  });

  app.patch(
    "/courses/:courseId/lessons/:lessonId",
    { preHandler: staff, bodyLimit: 600_000 },
    async (req, reply) => {
      const p = req.params as Params;
      const user = req.auth!.user;
      const course = await findManageableCourse(user, p.courseId);
      if (!course) return reply.code(404).send(NOT_FOUND);
      const lesson = await findLesson(course.id, p.lessonId);
      if (!lesson) return reply.code(404).send(NOT_FOUND);
      const parsed = saveLessonBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send(badBody(parsed.error));
      const d = parsed.data;

      // Only content in the lesson format is ever stored (security gate area 4).
      let doc: Prisma.InputJsonValue | undefined;
      if (d.body !== undefined) {
        const checked = validateDocument(d.body);
        if (!checked.ok) {
          return reply.code(400).send({
            error: "validation_failed",
            message: "The lesson contains content that is not allowed.",
            fields: { body: checked.errors.map((e) => e.message) },
            details: checked.errors,
          });
        }
        doc = checked.doc as unknown as Prisma.InputJsonValue;
      }

      const saved = await db.$transaction(async (tx) => {
        // The version must still be the one the editor opened.
        const res = await tx.lesson.updateMany({
          where: { id: lesson.id, version: d.version, deletedAt: null },
          data: {
            ...(d.title !== undefined ? { title: d.title } : {}),
            ...(doc !== undefined ? { body: doc } : {}),
            version: { increment: 1 },
          },
        });
        if (res.count !== 1) return null;

        if (doc !== undefined) {
          await tx.lessonRevision.create({
            data: { lessonId: lesson.id, version: d.version + 1, body: doc, savedBy: user.id },
          });
          const old = await tx.lessonRevision.findMany({
            where: { lessonId: lesson.id },
            orderBy: { savedAt: "desc" },
            skip: MAX_REVISIONS,
            select: { id: true },
          });
          if (old.length > 0) {
            await tx.lessonRevision.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
          }
        }
        return tx.lesson.findUniqueOrThrow({
          where: { id: lesson.id },
          select: { id: true, version: true, title: true, updatedAt: true },
        });
      });

      if (!saved) {
        const current = await db.lesson.findUnique({
          where: { id: lesson.id },
          select: { version: true, title: true, body: true },
        });
        return reply.code(409).send({
          error: "version_conflict",
          message: "Someone saved this lesson after you opened it. Review the newer version before you save again.",
          currentVersion: current?.version,
          current: current ? { title: current.title, body: current.body } : null,
        });
      }
      return { lesson: saved };
    },
  );

  app.post("/courses/:courseId/lessons/:lessonId/move", { preHandler: staff }, async (req, reply) => {
    const p = req.params as Params;
    const course = await findManageableCourse(req.auth!.user, p.courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const lesson = await findLesson(course.id, p.lessonId);
    if (!lesson) return reply.code(404).send(NOT_FOUND);
    const parsed = moveBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send(badBody(parsed.error));

    const siblings = await db.lesson.findMany({
      where: { moduleId: lesson.moduleId, deletedAt: null },
      select: { id: true, position: true },
    });
    const plan = planMove(siblings, lesson.id, parsed.data.direction);
    if (plan.kind === "single") {
      await db.lesson.update({ where: { id: plan.id }, data: { position: plan.position } });
    } else if (plan.kind === "renumber") {
      await db.$transaction(
        plan.order.map((id, i) =>
          db.lesson.update({ where: { id }, data: { position: (i + 1) * POSITION_STEP } }),
        ),
      );
    }
    return { moved: plan.kind !== "none" };
  });

  app.delete("/courses/:courseId/lessons/:lessonId", { preHandler: staff }, async (req, reply) => {
    const p = req.params as Params;
    const user = req.auth!.user;
    const course = await findManageableCourse(user, p.courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const lesson = await findLesson(course.id, p.lessonId);
    if (!lesson) return reply.code(404).send(NOT_FOUND);

    const confirmed = (req.query as { confirm?: string }).confirm === "1";
    if (lesson.publishedAt && !confirmed) {
      return reply.code(409).send({
        error: "needs_confirmation",
        message:
          "This lesson is published. Deleting it removes it for learners, and their progress in it will no longer count. Confirm to delete it anyway.",
      });
    }
    await db.lesson.update({ where: { id: lesson.id }, data: { deletedAt: new Date() } });
    await audit({
      actorId: user.id,
      action: "lesson.deleted",
      entityType: "lesson",
      entityId: lesson.id,
      metadata: { courseId: course.id, wasPublished: lesson.publishedAt !== null },
    });
    return reply.code(204).send();
  });

  app.get("/courses/:courseId/lessons/:lessonId/check", { preHandler: staff }, async (req, reply) => {
    const p = req.params as Params;
    const course = await findManageableCourse(req.auth!.user, p.courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const lesson = await findLesson(course.id, p.lessonId);
    if (!lesson) return reply.code(404).send(NOT_FOUND);

    const parsed = validateDocument(lesson.body);
    const issues: Issue[] = parsed.ok
        ? checkDocument(parsed.doc, { videos: await loadVideoInfo(db, course.id) })
      : [{
          rule: "BODY_INVALID",
          severity: "error",
          location: [],
          message: "This lesson contains content that is not allowed.",
          fix: "Remove the content that is not allowed, or restore an earlier version.",
        }];
    return {
      issues,
      canPublish: canPublish(issues),
      note: "These checks find many common problems but not all of them. Use the manual checklist as well.",
    };
  });
}