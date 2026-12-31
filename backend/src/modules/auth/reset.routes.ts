import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../../lib/db";
import { audit } from "../../lib/audit";
import {
  checkPasswordPolicy,
  hashPassword,
  isBreachedPassword,
} from "./password";
import { sendPasswordReset } from "./forgot.service";
import { normalizeResetCode } from "./reset-code";
import { hashToken, revokeAllSessions } from "./session.service";
import { clearFailures, throttleKey } from "./throttle.service";

const body = z.object({
  identifier: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter your username or email address.")
    .max(254),
  code: z.string().trim().min(1, "Enter your reset code.").max(40),
  password: z.string().max(128, "Use at most 128 characters."),
});

const forgotBody = body.pick({ identifier: true });

// One answer for every failure: wrong account, wrong code, used, expired.
const INVALID = {
  error: "reset_invalid",
  message:
    "The username or code is not correct, or the code has expired. Ask for a new code and try again.",
};

export async function resetRoutes(app: FastifyInstance) {
  app.post(
    "/auth/forgot-password",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const parsed = forgotBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }
      // Not awaited on purpose: the answer and its timing are the same for every account.
      void sendPasswordReset(parsed.data.identifier).catch((error) =>
        req.log.error({ err: error }, "password reset email failed"),
      );
      return reply.code(202).send({ status: "accepted" });
    },
  );

  app.post(
    "/auth/reset-password",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const parsed = body.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }
      const { identifier, code, password } = parsed.data;

      const policyError = checkPasswordPolicy(password);
      if (policyError) {
        return reply
          .code(400)
          .send({ error: "validation_failed", fields: { password: [policyError] } });
      }
      if (await isBreachedPassword(password)) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: {
            password: [
              "This password has appeared in a data breach. Please choose a different one.",
            ],
          },
        });
      }

      // Hash before any lookup, so the time taken does not reveal whether the account exists.
      const passwordHash = await hashPassword(password);

      const raw = normalizeResetCode(code);
      if (!raw) return reply.code(400).send(INVALID);

      const user = await db.user.findFirst({
        where: { OR: [{ email: identifier }, { username: identifier }], status: "active" },
      });
      const record = user
        ? await db.passwordResetCode.findFirst({
            where: {
              userId: user.id,
              codeHash: hashToken(raw),
              usedAt: null,
              expiresAt: { gt: new Date() },
            },
          })
        : null;
      if (!user || !record) return reply.code(400).send(INVALID);

      const ok = await db.$transaction(async (tx) => {
        const claimed = await tx.passwordResetCode.updateMany({
          where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
          data: { usedAt: new Date() },
        });
        if (claimed.count !== 1) return false;
        // The person chose this password, so a temporary one from an admin no longer applies.
        await tx.user.update({
          where: { id: user.id },
          data: { passwordHash, mustChangePassword: false },
        });
        // Any other code for this account stops working too.
        await tx.passwordResetCode.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: new Date() },
        });
        return true;
      });
      if (!ok) return reply.code(400).send(INVALID);

      // Every existing session ends, on every device (TRD 5.1).
      await revokeAllSessions(user.id);
      await clearFailures(throttleKey(identifier));
      await audit({
        actorId: user.id,
        action: "password.reset_with_code",
        entityType: "user",
        entityId: user.id,
      });
      return { status: "password_changed" };
    },
  );
}
