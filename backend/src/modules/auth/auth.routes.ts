import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "../../lib/db";
import { csrfTokenFor } from "../../lib/csrf";
import { SESSION_COOKIE, requireAuth, setSessionCookie } from "./auth.plugin";
import { loginBody, registerBody } from "./auth.schemas";
import { audit } from "../../lib/audit";
import { rowToPrefs } from "../preferences/preferences";
import { autoJoinOrganizationId } from "../orgs/autojoin";
import {
  checkPasswordPolicy,
  dummyHash,
  hashPassword,
  isBreachedPassword,
  verifyPassword,
} from "./password";
import { createSession, revokeSession } from "./session.service";
import {
  clearFailures,
  describeWait,
  recordFailure,
  secondsLocked,
  throttleKey,
} from "./throttle.service";

export async function authRoutes(app: FastifyInstance) {
  app.post(
    "/auth/register",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const parsed = registerBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }
      const { displayName, email, username, password } = parsed.data;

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

      try {
               const organizationId = await autoJoinOrganizationId();
        const user = await db.user.create({
          data: {
            displayName,
            email,
            username,
            passwordHash: await hashPassword(password),
            organizationId: organizationId ?? undefined,
            roles: { create: { role: "learner" } },
            identities: {
              create: { provider: "password", providerSubject: (email ?? username)! },
            },
          },
        });
        if (organizationId) {
          await audit({
            actorId: user.id,
            action: "membership.auto_joined",
            entityType: "organization",
            entityId: organizationId,
          });
        }

        const token = await createSession(user.id, req.headers["user-agent"]);
        setSessionCookie(reply, token);
        return reply.code(201).send({
          user: { id: user.id, displayName: user.displayName, roles: ["learner"] },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          return reply.code(409).send({
            error: "already_registered",
            message: "An account with that email or username already exists.",
          });
        }
        throw err;
      }
    },
  );

  app.post(
    "/auth/login",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const parsed = loginBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }
      const { identifier, password } = parsed.data;

      // A locked identifier is refused before any password is checked, so
      // guessing cannot continue. Real and unknown accounts get the same answer.
      const key = throttleKey(identifier);
      const wait = await secondsLocked(key);
      if (wait > 0) {
        reply.header("retry-after", String(wait));
        return reply.code(429).send({
          error: "login_locked",
          message: `Too many sign-in attempts. Wait ${describeWait(wait)} and try again.`,
          retryAfterSeconds: wait,
        });
      }

      const user = await db.user.findFirst({
        where: { OR: [{ email: identifier }, { username: identifier }] },
        include: { roles: true },
      });

      // Always run one verification, so timing does not reveal whether the account exists.
      const valid = await verifyPassword(
        user?.passwordHash ?? (await dummyHash),
        password,
      );

      if (!user || !user.passwordHash || !valid || user.status !== "active") {
        await recordFailure(key);
        return reply.code(401).send({
          error: "invalid_credentials",
          message: "The email, username or password is not correct.",
        });
      }

      await clearFailures(key);
      await db.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
      const token = await createSession(user.id, req.headers["user-agent"]);
      setSessionCookie(reply, token);
      return {
        user: {
          id: user.id,
          displayName: user.displayName,
          roles: user.roles.map((r) => r.role),
          mustChangePassword: user.mustChangePassword,
        },
      };
    },
  );

  app.post("/auth/logout", async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await revokeSession(token);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.code(204).send();
  });

    // Also drives the 2-minute session-expiry warning (PRD F1) and carries the
  // saved display settings, so the layout needs no second request.
  app.get("/auth/me", { preHandler: requireAuth }, async (req) => {
    const row = await db.displayPreference.findUnique({ where: { userId: req.auth!.user.id } });
    return {
      user: req.auth!.user,
      expiresAt: req.auth!.expiresAt.toISOString(),
      preferences: row ? rowToPrefs(row) : null,
    };
  });

  // The token is bound to this session. A hostile page cannot read it (we send
  // no CORS headers), so only our own code can send it back.
  app.get("/auth/csrf", { preHandler: requireAuth }, async (req) => ({
    csrfToken: csrfTokenFor(req.cookies[SESSION_COOKIE]!),
  }));
}