import type { Certificate } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../../lib/db";
import { requireAuth } from "../auth/auth.plugin";
import { NOT_FOUND, parseId } from "../content/access";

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
  app.get("/me/certificates", { preHandler: requireAuth }, async (req) => {
    const rows = await db.certificate.findMany({
      where: { userId: req.auth!.user.id, supersededAt: null },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });
    return { certificates: rows.map(mine) };
  });

  app.get("/me/certificates/:id", { preHandler: requireAuth }, async (req, reply) => {
    const id = parseId((req.params as { id?: string }).id);
    if (!id) return reply.code(404).send(NOT_FOUND);
    const c = await db.certificate.findFirst({ where: { id, userId: req.auth!.user.id } });
    if (!c) return reply.code(404).send(NOT_FOUND);
    return { certificate: mine(c) };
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