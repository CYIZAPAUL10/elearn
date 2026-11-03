import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../../lib/db";
import { audit } from "../../lib/audit";
import { requireRole } from "../auth/policy";
import { newResetCode } from "../auth/reset-code";
import { hashToken } from "../auth/session.service";

const idParam = z.object({ id: z.uuid() });
const RESET_MINUTES = 60;

export async function membersRoutes(app: FastifyInstance) {
  app.get(
    "/orgs/current/members",
    { preHandler: requireRole("admin") },
    async (req, reply) => {
      const orgId = req.auth!.user.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });

      const users = await db.user.findMany({
        where: { organizationId: orgId, status: "active" },
        orderBy: { displayName: "asc" },
        take: 500,
        select: {
          id: true,
          displayName: true,
          email: true,
          username: true,
          roles: { select: { role: true } },
        },
      });
      return {
        members: users.map((u) => ({
          id: u.id,
          displayName: u.displayName,
          email: u.email,
          username: u.username,
          roles: u.roles.map((r) => r.role),
        })),
      };
    },
  );

  app.post(
    "/orgs/current/members/:id/reset-code",
    {
      preHandler: requireRole("admin"),
      config: { rateLimit: { max: 20, timeWindow: "1 minute" } },
    },
    async (req, reply) => {
      const actor = req.auth!.user;
      const orgId = actor.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });

      const params = idParam.safeParse(req.params);
      const notFound = { error: "not_found", message: "That person was not found." };
      if (!params.success) return reply.code(404).send(notFound);

      const target = await db.user.findFirst({
        where: { id: params.data.id, organizationId: orgId, status: "active" },
        include: { roles: true },
      });
      if (!target) return reply.code(404).send(notFound);

      if (target.id === actor.id) {
        return reply.code(403).send({
          error: "forbidden",
          message: "You cannot create a reset code for your own account.",
        });
      }
      if (target.roles.some((r) => r.role !== "learner")) {
        return reply.code(403).send({
          error: "forbidden",
          message: "Reset codes can only be created for learners.",
        });
      }

      const { raw, display } = newResetCode();
      const expiresAt = new Date(Date.now() + RESET_MINUTES * 60 * 1000);

      // Older unused codes for this person stop working.
      await db.$transaction([
        db.passwordResetCode.updateMany({
          where: { userId: target.id, usedAt: null, expiresAt: { gt: new Date() } },
          data: { expiresAt: new Date() },
        }),
        db.passwordResetCode.create({
          data: {
            userId: target.id,
            codeHash: hashToken(raw),
            expiresAt,
            createdBy: actor.id,
          },
        }),
      ]);

      await audit({
        actorId: actor.id,
        action: "password_reset_code.created",
        entityType: "user",
        entityId: target.id,
        metadata: { organizationId: orgId },
      });

      return reply.code(201).send({
        resetCode: { code: display, expiresAt: expiresAt.toISOString() },
        member: { displayName: target.displayName },
      });
    },
  );
}