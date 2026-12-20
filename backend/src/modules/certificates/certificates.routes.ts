import type { Certificate } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../../config/env";
import { db } from "../../lib/db";
import { requireAuth } from "../auth/auth.plugin";
import { NOT_FOUND, parseId } from "../content/access";
import { parseStoredDesign } from "./design";
import { certificateDesignRoutes } from "./design.routes";
import { fetchDesignImages, webImageUrls } from "./design-images";
import { fileSlug, renderCertificatePdf } from "./pdf";
const mine = (c: Certificate) => ({
  id: c.id,
  courseId: c.courseId,
  courseTitle: c.courseTitle,
  organizationName: c.organizationName,
  recipientName: c.recipientName,
  issuedAt: c.issuedAt,
  code: c.code,
  verificationEnabled: c.verificationEnabled,
  superseded: c.supersededAt !== null,
});
const CODE = /^[A-Za-z0-9_-]{20,64}$/;
export async function certificateRoutes(app: FastifyInstance) {
  await certificateDesignRoutes(app);
  app.get("/me/certificates", { preHandler: requireAuth }, async (req) => {
    const rows = await db.certificate.findMany({
      where: { userId: req.auth!.user.id, supersededAt: null },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });
    return { certificates: rows.map(mine) };
  });
  // The certificate, with the design it was issued with. Certificates from before designs have none.
  app.get("/me/certificates/:id", { preHandler: requireAuth }, async (req, reply) => {
    const id = parseId((req.params as { id?: string }).id);
    if (!id) return reply.code(404).send(NOT_FOUND);
    const c = await db.certificate.findFirst({ where: { id, userId: req.auth!.user.id } });
    if (!c) return reply.code(404).send(NOT_FOUND);
    const design = parseStoredDesign(c.design);
    return {
      certificate: mine(c),
      design,
      images: design ? await webImageUrls(c.courseId, design) : null,
    };
  });
  // The learner turns public verification on or off.
  app.post("/me/certificates/:id/verification", { preHandler: requireAuth }, async (req, reply) => {
    const id = parseId((req.params as { id?: string }).id);
    const body = z.object({ enabled: z.boolean() }).safeParse(req.body);
    if (!id) return reply.code(404).send(NOT_FOUND);
    if (!body.success) return reply.code(400).send({ error: "validation_failed" });
    const changed = await db.certificate.updateMany({
      where: { id, userId: req.auth!.user.id },
      data: { verificationEnabled: body.data.enabled },
    });
    if (changed.count === 0) return reply.code(404).send(NOT_FOUND);
    const c = await db.certificate.findUnique({ where: { id } });
    return { certificate: c ? mine(c) : null };
  });
  // The PDF copy of the certificate page. Only the owner, and only the current certificate.
  app.get("/me/certificates/:id/pdf", { preHandler: requireAuth }, async (req, reply) => {
    const id = parseId((req.params as { id?: string }).id);
    if (!id) return reply.code(404).send(NOT_FOUND);
    const c = await db.certificate.findFirst({
      where: { id, userId: req.auth!.user.id, supersededAt: null },
    });
    if (!c) return reply.code(404).send(NOT_FOUND);
    const design = parseStoredDesign(c.design);
    const images = design ? await fetchDesignImages(c.courseId, design) : undefined;
    const pdf = await renderCertificatePdf({
      recipientName: c.recipientName,
      courseTitle: c.courseTitle,
      organizationName: c.organizationName,
      issuedAt: c.issuedAt,
      verifyUrl: c.verificationEnabled ? `${env.WEB_ORIGIN.replace(/\/+$/, "")}/verify/${c.code}` : null,
      design,
      images,
    });
    return reply
      .header("content-type", "application/pdf")
      .header("content-disposition", `attachment; filename="certificate-${fileSlug(c.courseTitle)}.pdf"`)
      .header("cache-control", "private, no-store")
      .send(pdf);
  });
  // Public. Shows only whether the certificate is valid, the name, the course, the organisation and the date.
  // A code that is unknown, or that its owner has switched off, gets the same answer.
  app.get(
    "/verify/:code",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const code = String((req.params as { code?: string }).code ?? "");
      if (!CODE.test(code)) return reply.code(404).send(NOT_FOUND);
      const c = await db.certificate.findUnique({ where: { code } });
      if (!c || !c.verificationEnabled) return reply.code(404).send(NOT_FOUND);
      if (c.supersededAt) return { valid: false, status: "replaced" };
      return {
        valid: true,
        name: c.recipientName,
        course: c.courseTitle,
        organization: c.organizationName,
        date: c.issuedAt,
      };
    },
  );
}