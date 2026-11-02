import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "../../lib/db";
import { env } from "../../config/env";
import { audit } from "../../lib/audit";
import { sendEmail } from "../../lib/email";
import { setSessionCookie } from "../auth/auth.plugin";
import {
  checkPasswordPolicy,
  hashPassword,
  isBreachedPassword,
} from "../auth/password";
import { requireRole } from "../auth/policy";
import {
  createSession,
  generateToken,
  hashToken,
} from "../auth/session.service";
import { invitationEmail } from "./invitation.email";

const INVITE_DAYS = 14;

const createBody = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254),
  roles: z
    .array(z.enum(["learner", "instructor", "admin"]))
    .min(1, "Choose at least one role.")
    .max(3),
});

const acceptBody = z.object({
  displayName: z.string().trim().min(1, "Enter your name.").max(100),
  password: z.string().max(128, "Use at most 128 characters."),
});

// Same answer for unknown, used and expired links: nothing to probe.
const INVALID = {
  error: "invitation_invalid",
  message:
    "This invitation link is not valid or has expired. Ask your organisation to send a new one.",
};

async function findValidInvitation(token: string) {
  if (token.length < 20 || token.length > 100) return null;
  const inv = await db.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { organization: true },
  });
  if (!inv || inv.usedAt || inv.expiresAt <= new Date()) return null;
  return inv;
}

export async function invitationRoutes(app: FastifyInstance) {
  // ---- Admin: create an invitation for their own organisation ----
  app.post(
    "/orgs/current/invitations",
    {
      preHandler: requireRole("admin"),
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
    },
    async (req, reply) => {
      const actor = req.auth!.user;
      const orgId = actor.organizationId;
      if (!orgId) {
        return reply.code(403).send({
          error: "forbidden",
          message: "You do not belong to an organisation.",
        });
      }

      const parsed = createBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }
      const { email } = parsed.data;
      const roles = [...new Set(parsed.data.roles)];

      if (await db.user.findUnique({ where: { email } })) {
        return reply.code(409).send({
          error: "account_exists",
          message: "Someone with this email address already has an account.",
        });
      }

      const org = await db.organization.findUnique({ where: { id: orgId } });
      if (!org) return reply.code(403).send({ error: "forbidden" });

      const token = generateToken();
      const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);

      // One live invitation per email: older unused ones are closed.
      const invitation = await db.$transaction(async (tx) => {
        await tx.invitation.updateMany({
          where: {
            organizationId: orgId,
            email,
            usedAt: null,
            expiresAt: { gt: new Date() },
          },
          data: { expiresAt: new Date() },
        });
        return tx.invitation.create({
          data: {
            organizationId: orgId,
            email,
            roles,
            tokenHash: hashToken(token),
            expiresAt,
            createdBy: actor.id,
          },
        });
      });

      const link = `${env.WEB_ORIGIN}/invite/${token}`;
      try {
        await sendEmail({
          to: email,
          ...invitationEmail({
            organizationName: org.name,
            link,
            roles,
            days: INVITE_DAYS,
          }),
        });
      } catch (err) {
        req.log.error({ err }, "invitation email failed");
        await db.invitation.delete({ where: { id: invitation.id } });
        return reply.code(502).send({
          error: "email_failed",
          message: "The invitation email could not be sent. Please try again.",
        });
      }

      await audit({
        actorId: actor.id,
        action: "invitation.created",
        entityType: "invitation",
        entityId: invitation.id,
        metadata: { organizationId: orgId, roles },
      });

      return reply.code(201).send({
        invitation: {
          id: invitation.id,
          email,
          roles,
          expiresAt: expiresAt.toISOString(),
        },
      });
    },
  );

  // ---- Admin: pending invitations of their own organisation ----
  app.get(
    "/orgs/current/invitations",
    { preHandler: requireRole("admin") },
    async (req, reply) => {
      const orgId = req.auth!.user.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });

      const pending = await db.invitation.findMany({
        where: { organizationId: orgId, usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: { id: true, email: true, roles: true, expiresAt: true, createdAt: true },
      });
      return { invitations: pending };
    },
  );

  // ---- Public: look at an invitation before accepting it ----
  app.get(
    "/invitations/:token",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const { token } = req.params as { token: string };
      const inv = await findValidInvitation(token);
      if (!inv) return reply.code(404).send(INVALID);
      return {
        organizationName: inv.organization.name,
        email: inv.email,
        roles: inv.roles,
        expiresAt: inv.expiresAt.toISOString(),
      };
    },
  );

  // ---- Public: accept it, creating the account and signing in ----
  app.post(
    "/invitations/:token/accept",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const { token } = req.params as { token: string };
      const inv = await findValidInvitation(token);
      if (!inv) return reply.code(404).send(INVALID);

      const parsed = acceptBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }
      const { displayName, password } = parsed.data;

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

      const passwordHash = await hashPassword(password);

      try {
        // Claim the invitation and create the account together. If two
        // requests race, only one claim succeeds, and a failure rolls back both.
        const user = await db.$transaction(async (tx) => {
          const claimed = await tx.invitation.updateMany({
            where: { id: inv.id, usedAt: null, expiresAt: { gt: new Date() } },
            data: { usedAt: new Date() },
          });
          if (claimed.count !== 1) return null;

          return tx.user.create({
            data: {
              organizationId: inv.organizationId,
              email: inv.email,
              emailVerifiedAt: new Date(), // the invitation went to this address
              displayName,
              passwordHash,
              roles: { create: inv.roles.map((role) => ({ role })) },
              identities: {
                create: { provider: "password", providerSubject: inv.email },
              },
            },
          });
        });

        if (!user) return reply.code(404).send(INVALID);

        await audit({
          actorId: user.id,
          action: "invitation.accepted",
          entityType: "invitation",
          entityId: inv.id,
          metadata: { organizationId: inv.organizationId, roles: inv.roles },
        });

        const sessionToken = await createSession(user.id, req.headers["user-agent"]);
        setSessionCookie(reply, sessionToken);
        return reply.code(201).send({
          user: { id: user.id, displayName: user.displayName, roles: inv.roles },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          return reply.code(409).send({
            error: "account_exists",
            message: "An account with this email address already exists.",
          });
        }
        throw err;
      }
    },
  );
}