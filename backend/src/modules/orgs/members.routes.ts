import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { db } from "../../lib/db";
import { audit } from "../../lib/audit";
import { requireRole } from "../auth/policy";
import { newResetCode } from "../auth/reset-code";
import { hashToken } from "../auth/session.service";
import { changeRoles, changeStatus } from "./member-admin.service";

const idParam = z.object({ id: z.uuid() });
const rolesBody = z.object({ roles: z.array(z.enum(["learner", "instructor", "admin"])).min(1).max(3) });
const RESET_MINUTES = 60;
const NOT_FOUND = { error: "not_found", message: "That person was not found." };
const LIMIT = { rateLimit: { max: 30, timeWindow: "1 minute" } };

function refuse(reply: FastifyReply, reason: "not_found" | "self" | "forbidden", selfMessage: string) {
  if (reason === "not_found") return reply.code(404).send(NOT_FOUND);
  if (reason === "self") return reply.code(403).send({ error: "forbidden", message: selfMessage });
  return reply.code(403).send({ error: "forbidden", message: "You no longer have permission to do this." });
}

export async function membersRoutes(app: FastifyInstance) {
  app.get(
    "/orgs/current/members",
    { preHandler: requireRole("admin") },
    async (req, reply) => {
      const orgId = req.auth!.user.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });
      const withDisabled = (req.query as { include?: string }).include === "disabled";

      const users = await db.user.findMany({
        where: { organizationId: orgId, status: withDisabled ? { in: ["active", "disabled"] } : "active" },
        orderBy: { displayName: "asc" },
        take: 500,
        select: {
          id: true,
          displayName: true,
          email: true,
          username: true,
          status: true,
          roles: { select: { role: true } },
        },
      });
      return {
        members: users.map((u) => ({
          id: u.id,
          displayName: u.displayName,
          email: u.email,
          username: u.username,
          status: u.status,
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
      if (!params.success) return reply.code(404).send(NOT_FOUND);

      const target = await db.user.findFirst({
        where: { id: params.data.id, organizationId: orgId, status: "active" },
        include: { roles: true },
      });
      if (!target) return reply.code(404).send(NOT_FOUND);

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

  // Set a person's roles. Their sessions end, so the new roles apply at the next sign-in.
  app.post(
    "/orgs/current/members/:id/roles",
    { preHandler: requireRole("admin"), config: LIMIT },
    async (req, reply) => {
      const actor = req.auth!.user;
      const orgId = actor.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });
      const params = idParam.safeParse(req.params);
      if (!params.success) return reply.code(404).send(NOT_FOUND);
      const body = rolesBody.safeParse(req.body);
      if (!body.success) {
        return reply.code(400).send({ error: "invalid_request", message: "Choose at least one role." });
      }

      const r = await changeRoles({ id: actor.id, organizationId: orgId }, params.data.id, body.data.roles);
      if (!r.ok) return refuse(reply, r.reason, "You cannot change your own roles.");
      if (r.changed) {
        await audit({
          actorId: actor.id,
          action: "member.roles_changed",
          entityType: "user",
          entityId: params.data.id,
          metadata: { organizationId: orgId, from: r.before, to: r.after },
        });
      }
      return { member: { id: params.data.id, roles: r.after }, changed: r.changed };
    },
  );

  // Disable and re-enable. Nothing is deleted; progress and certificates stay.
  for (const [path, to, action, selfMessage] of [
    ["disable", "disabled", "member.disabled", "You cannot disable your own account."],
    ["enable", "active", "member.enabled", "You cannot change your own account."],
  ] as const) {
    app.post(
      `/orgs/current/members/:id/${path}`,
      { preHandler: requireRole("admin"), config: LIMIT },
      async (req, reply) => {
        const actor = req.auth!.user;
        const orgId = actor.organizationId;
        if (!orgId) return reply.code(403).send({ error: "forbidden" });
        const params = idParam.safeParse(req.params);
        if (!params.success) return reply.code(404).send(NOT_FOUND);

        const r = await changeStatus({ id: actor.id, organizationId: orgId }, params.data.id, to);
        if (!r.ok) return refuse(reply, r.reason, selfMessage);
        if (r.changed) {
          await audit({
            actorId: actor.id,
            action,
            entityType: "user",
            entityId: params.data.id,
            metadata: { organizationId: orgId },
          });
        }
        return { member: { id: params.data.id, status: to }, changed: r.changed };
      },
    );
  }
}