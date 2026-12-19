import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { db } from "../../lib/db";
import { audit } from "../../lib/audit";
import { checkPasswordPolicy, hashPassword, isBreachedPassword } from "../auth/password";
import { requireRole } from "../auth/policy";
import { newResetCode } from "../auth/reset-code";
import { hashToken } from "../auth/session.service";
import { changeRoles, changeStatus } from "./member-admin.service";
import {
  createMember,
  removeMember,
  setMemberPassword,
  updateMemberDetails,
  type MemberFail,
} from "./member-crud.service";
import { REMOVE_PHRASE, createMemberBody, detailsBody, passwordBody, removeBody, removePhraseMatches } from "./member-schemas";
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
function refuseMember(reply: FastifyReply, r: MemberFail, selfMessage: string) {
  if (r.reason === "conflict") {
    const label = r.field === "email" ? "email address" : "username";
    return reply.code(409).send({
      error: "conflict",
      fields: { [r.field]: [`Someone already uses this ${label}.`] },
    });
  }
  if (r.reason === "no_sign_in") {
    return reply.code(400).send({
      error: "validation_failed",
      fields: { email: ["A person needs an email address or a username to sign in."] },
    });
  }
  return refuse(reply, r.reason, selfMessage);
}
// The same rules as registration: length, and not found in a known data breach.
async function passwordProblem(password: string): Promise<string | null> {
  const policy = checkPasswordPolicy(password);
  if (policy) return policy;
  if (await isBreachedPassword(password)) {
    return "This password has appeared in a data breach. Choose a different one.";
  }
  return null;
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
  // Add a person directly, with a temporary password they must replace at first sign-in.
  app.post(
    "/orgs/current/members",
    { preHandler: requireRole("admin"), config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const actor = req.auth!.user;
      const orgId = actor.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });
      const parsed = createMemberBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "validation_failed", fields: z.flattenError(parsed.error).fieldErrors });
      }
      const { password, ...person } = parsed.data;
      const problem = await passwordProblem(password);
      if (problem) return reply.code(400).send({ error: "validation_failed", fields: { password: [problem] } });
      const r = await createMember(
        { id: actor.id, organizationId: orgId },
        { ...person, passwordHash: await hashPassword(password) },
      );
      if (!r.ok) return refuseMember(reply, r, "You cannot do this to your own account.");
      return reply.code(201).send({ member: r.member });
    },
  );
  // Change a person's name, email address or username.
  app.post(
    "/orgs/current/members/:id/details",
    { preHandler: requireRole("admin"), config: LIMIT },
    async (req, reply) => {
      const actor = req.auth!.user;
      const orgId = actor.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });
      const params = idParam.safeParse(req.params);
      if (!params.success) return reply.code(404).send(NOT_FOUND);
      const parsed = detailsBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "validation_failed", fields: z.flattenError(parsed.error).fieldErrors });
      }
      const r = await updateMemberDetails({ id: actor.id, organizationId: orgId }, params.data.id, parsed.data);
      if (!r.ok) return refuseMember(reply, r, "Change your own details on your account page.");
      return {
        changed: r.changed,
        signInChanged: r.signInChanged,
        nameChanged: r.nameChanged,
        certificatesReissued: r.certificatesReissued,
      };
    },
  );
  // Set a temporary password. The person is signed out everywhere and must choose their own.
  app.post(
    "/orgs/current/members/:id/password",
    { preHandler: requireRole("admin"), config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const actor = req.auth!.user;
      const orgId = actor.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });
      const params = idParam.safeParse(req.params);
      if (!params.success) return reply.code(404).send(NOT_FOUND);
      const parsed = passwordBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "validation_failed", fields: z.flattenError(parsed.error).fieldErrors });
      }
      const problem = await passwordProblem(parsed.data.password);
      if (problem) return reply.code(400).send({ error: "validation_failed", fields: { password: [problem] } });
      const r = await setMemberPassword(
        { id: actor.id, organizationId: orgId },
        params.data.id,
        await hashPassword(parsed.data.password),
      );
      if (!r.ok) return refuse(reply, r.reason, "Change your own password on your account page.");
      return { changed: true };
    },
  );
  // Remove a person. Their details go; their progress and certificates stay under "Former member".
  app.post(
    "/orgs/current/members/:id/delete",
    { preHandler: requireRole("admin"), config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const actor = req.auth!.user;
      const orgId = actor.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });
      const params = idParam.safeParse(req.params);
      if (!params.success) return reply.code(404).send(NOT_FOUND);
      const parsed = removeBody.safeParse(req.body ?? {});
      if (!parsed.success || !removePhraseMatches(parsed.data.confirm)) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: { confirm: [`Type the words \u201C${REMOVE_PHRASE}\u201D exactly as shown.`] },
        });
      }
      const r = await removeMember({ id: actor.id, organizationId: orgId }, params.data.id);
      if (!r.ok) return refuse(reply, r.reason, "You cannot delete your own account here.");
      return { deleted: true };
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