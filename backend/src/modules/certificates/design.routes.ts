import type { FastifyInstance } from "fastify";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { env } from "../../config/env";
import { db } from "../../lib/db";
import { NOT_FOUND, findManageableCourse } from "../content/access";
import { staff } from "../content/structure.routes";
import {
  DEFAULT_DESIGN,
  describeIssues,
  designAssetIds,
  designSchema,
  parseStoredDesign,
  type CertificateDesign,
} from "./design";
import { fetchDesignImages, webImageUrls } from "./design-images";
import { issueMissingCertificates } from "./issue";
import { fileSlug, renderCertificatePdf } from "./pdf";
const enabledBody = z.object({ enabled: z.boolean() });
type Params = { courseId?: string };
async function snapshot(course: { id: string; certificateEnabled: boolean; certificateDesign: unknown }) {
  const stored = parseStoredDesign(course.certificateDesign);
  const design: CertificateDesign = stored ?? DEFAULT_DESIGN;
  return {
    enabled: course.certificateEnabled,
    custom: stored !== null,
    design,
    images: await webImageUrls(course.id, design),
  };
}
// For instructors and admins: switch certificates on or off for a course, and design them.
export async function certificateDesignRoutes(app: FastifyInstance) {
  app.get(
    "/courses/:courseId/certificate",
    { preHandler: staff, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const course = await findManageableCourse(req.auth!.user, (req.params as Params).courseId);
      if (!course) return reply.code(404).send(NOT_FOUND);
      return snapshot(course);
    },
  );
  app.put(
    "/courses/:courseId/certificate/design",
    { preHandler: staff, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const course = await findManageableCourse(req.auth!.user, (req.params as Params).courseId);
      if (!course) return reply.code(404).send(NOT_FOUND);
      const parsed = designSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          message: "The certificate design has a problem.",
          problems: describeIssues(parsed.error.issues),
        });
      }
      const ids = designAssetIds(parsed.data);
      if (ids.length > 0) {
        const found = await db.mediaAsset.count({
          where: { id: { in: ids }, courseId: course.id, kind: "image", status: "ready" },
        });
        if (found !== ids.length) {
          return reply.code(400).send({
            error: "validation_failed",
            message: "The certificate design has a problem.",
            problems: ["One of the pictures is not available. Upload it again."],
          });
        }
      }
      const saved = await db.course.update({
        where: { id: course.id },
        data: { certificateDesign: parsed.data as unknown as Prisma.InputJsonValue },
      });
      return snapshot(saved);
    },
  );
  app.put(
    "/courses/:courseId/certificate/enabled",
    { preHandler: staff, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const course = await findManageableCourse(req.auth!.user, (req.params as Params).courseId);
      if (!course) return reply.code(404).send(NOT_FOUND);
      const body = enabledBody.safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "validation_failed" });
      const saved = await db.course.update({
        where: { id: course.id },
        data: { certificateEnabled: body.data.enabled },
      });
      // Learners who finished while certificates were off get theirs now.
      if (body.data.enabled && !course.certificateEnabled && !process.env.VITEST) {
        void issueMissingCertificates({ courseId: course.id }).catch((err) =>
          console.error("Could not issue the missed certificates", err),
        );
      }
      return snapshot(saved);
    },
  );
  // A real PDF of the saved design with a sample name, so the designer sees exactly what learners get.
  app.get(
    "/courses/:courseId/certificate/preview.pdf",
    { preHandler: staff, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const user = req.auth!.user;
      const course = await findManageableCourse(user, (req.params as Params).courseId);
      if (!course) return reply.code(404).send(NOT_FOUND);
      const org = await db.organization.findUnique({ where: { id: course.organizationId }, select: { name: true } });
      const design = parseStoredDesign(course.certificateDesign) ?? DEFAULT_DESIGN;
      const images = await fetchDesignImages(course.id, design);
      const pdf = await renderCertificatePdf({
        recipientName: "Alex Example",
        courseTitle: course.title,
        organizationName: org?.name ?? "Your organisation",
        issuedAt: new Date(),
        verifyUrl: `${env.WEB_ORIGIN.replace(/\/+$/, "")}/verify/sample-code-for-preview`,
        design,
        images,
      });
      return reply
        .header("content-type", "application/pdf")
        .header("content-disposition", `inline; filename="preview-${fileSlug(course.title)}.pdf"`)
        .header("cache-control", "private, no-store")
        .send(pdf);
    },
  );
}