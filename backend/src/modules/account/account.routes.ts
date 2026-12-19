import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../../config/env";
import { audit } from "../../lib/audit";
import { db } from "../../lib/db";
import { parseKeys } from "../at/keys";
import { SESSION_COOKIE, requireAuth } from "../auth/auth.plugin";
import { checkPasswordPolicy, hashPassword, isBreachedPassword, verifyPassword } from "../auth/password";
import { hashToken } from "../auth/session.service";
import { NOT_FOUND } from "../content/access";
import { changeDisplayName } from "./account.service";
import { DELETE_PHRASE, eraseAccount, phraseMatches } from "./delete.service";
import { cleanDisplayName } from "./display-name";
import { buildExport } from "./export.service";
// Tests call these routes many times from one address, so the limits apply outside tests only.
const EXPORT_LIMIT = process.env.VITEST ? 10_000 : 5;
const DELETE_LIMIT = process.env.VITEST ? 10_000 : 5;
const PASSWORD_LIMIT = process.env.VITEST ? 10_000 : 5;
const changePasswordBody = z.object({
  currentPassword: z.string().min(1, "Enter your current password.").max(128),
  newPassword: z.string().max(128, "Use at most 128 characters."),
});
export async function accountRoutes(app: FastifyInstance) {
  const atKeys = env.AT_OPT_IN_ENABLED ? parseKeys(env.AT_ENCRYPTION_KEYS) : null;
  app.post(
    "/me/display-name",
    { preHandler: requireAuth, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const user = req.auth!.user;
      const name = cleanDisplayName((req.body as { displayName?: unknown } | null | undefined)?.displayName);
      if (!name) {
        return reply.code(400).send({
          error: "invalid_request",
          message: "Enter a name of 1 to 80 characters, without control characters.",
        });
      }
      const r = await changeDisplayName(user.id, name);
      if (!r) return reply.code(404).send(NOT_FOUND);
      if (r.changed) {
        await audit({ actorId: user.id, action: "account.name_changed", entityType: "user", entityId: user.id });
      }
      return { displayName: name, ...r };
    },
  );
  // A person changes their own password. This is also how a temporary password is replaced.
  // The other sessions end; this one stays.
  app.post(
    "/me/password",
    { preHandler: requireAuth, config: { rateLimit: { max: PASSWORD_LIMIT, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const user = req.auth!.user;
      const parsed = changePasswordBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }
      const { currentPassword, newPassword } = parsed.data;
      const me = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
      if (!me?.passwordHash || !(await verifyPassword(me.passwordHash, currentPassword))) {
        return reply.code(403).send({ error: "wrong_password", message: "The current password is not correct." });
      }
      if (newPassword === currentPassword) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: { newPassword: ["Choose a password that is different from the current one."] },
        });
      }
      const policy = checkPasswordPolicy(newPassword);
      if (policy) {
        return reply.code(400).send({ error: "validation_failed", fields: { newPassword: [policy] } });
      }
      if (await isBreachedPassword(newPassword)) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: { newPassword: ["This password has appeared in a data breach. Choose a different one."] },
        });
      }
      const token = req.cookies[SESSION_COOKIE] ?? "";
      const newHash = await hashPassword(newPassword);
      await db.$transaction([
        db.user.update({ where: { id: user.id }, data: { passwordHash: newHash, mustChangePassword: false } }),
        db.session.updateMany({
          where: { userId: user.id, revokedAt: null, tokenHash: { not: hashToken(token) } },
          data: { revokedAt: new Date() },
        }),
      ]);
      await audit({ actorId: user.id, action: "account.password_changed", entityType: "user", entityId: user.id });
      return { changed: true };
    },
  );
  // A copy of the person's own data, as a file.
  app.get(
    "/me/data-export",
    { preHandler: requireAuth, config: { rateLimit: { max: EXPORT_LIMIT, timeWindow: "1 hour" } } },
    async (req, reply) => {
      const user = req.auth!.user;
      const data = await buildExport(user.id, atKeys);
      if (!data) return reply.code(404).send(NOT_FOUND);
      await audit({ actorId: user.id, action: "account.data_exported", entityType: "user", entityId: user.id });
      return reply
        .header("Content-Type", "application/json; charset=utf-8")
        .header("Content-Disposition", `attachment; filename="my-data-${data.exportedAt.slice(0, 10)}.json"`)
        .header("Cache-Control", "no-store")
        .send(JSON.stringify(data, null, 2));
    },
  );
  // What the deletion page needs to know: may this person delete, and must they enter a password?
  app.get("/me/delete-account", { preHandler: requireAuth }, async (req, reply) => {
    const me = await db.user.findUnique({
      where: { id: req.auth!.user.id },
      select: { passwordHash: true, roles: { select: { role: true } } },
    });
    if (!me) return reply.code(404).send(NOT_FOUND);
    return {
      allowed: me.roles.length === 1 && me.roles[0]!.role === "learner",
      needsPassword: me.passwordHash !== null,
      phrase: DELETE_PHRASE,
    };
  });
  // Erases the person's own account at once. The phrase is checked first, then the role, then the password.
  app.post(
    "/me/delete-account",
    { preHandler: requireAuth, config: { rateLimit: { max: DELETE_LIMIT, timeWindow: "10 minutes" } } },
    async (req, reply) => {
      const user = req.auth!.user;
      const body = (req.body ?? {}) as { confirm?: unknown; password?: unknown };
      if (!phraseMatches(body.confirm)) {
        return reply.code(400).send({
          error: "invalid_request",
          message: `Type the words \u201C${DELETE_PHRASE}\u201D exactly as shown.`,
        });
      }
      const me = await db.user.findUnique({ where: { id: user.id }, include: { roles: true } });
      if (!me) return reply.code(404).send(NOT_FOUND);
      if (me.roles.length !== 1 || me.roles[0]!.role !== "learner") {
        return reply.code(403).send({
          error: "forbidden",
          message: "Only learners can delete their own account here. Ask an admin for help.",
        });
      }
      if (me.passwordHash) {
        const ok = typeof body.password === "string" && (await verifyPassword(me.passwordHash, body.password));
        if (!ok) {
          return reply.code(403).send({ error: "wrong_password", message: "The password is not correct." });
        }
      }
      const result = await eraseAccount(user.id);
      if (result !== "deleted") return reply.code(403).send({ error: "forbidden", message: "This account cannot be deleted." });
      await audit({ actorId: user.id, action: "account.deleted", entityType: "user", entityId: user.id });
      reply.clearCookie(SESSION_COOKIE, { path: "/" });
      return { deleted: true };
    },
  );
}