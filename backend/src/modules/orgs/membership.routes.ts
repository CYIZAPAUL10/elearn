import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "../../lib/db";
import { audit } from "../../lib/audit";
import { requireAuth } from "../auth/auth.plugin";
import { requireRole } from "../auth/policy";
import { generateJoinCode, normalizeJoinCode } from "./joincode";

const createBody = z.object({
  maxUses: z.coerce
    .number()
    .int("Enter a whole number.")
    .min(1, "Enter at least 1.")
    .max(1000, "Enter at most 1000.")
    .default(100),
  expiresInDays: z.coerce
    .number()
    .int("Enter a whole number.")
    .min(1, "Enter at least 1 day.")
    .max(90, "Enter at most 90 days.")
    .default(30),
});

const joinBody = z.object({
  code: z.string().trim().min(1, "Enter your join code.").max(40),
});

const idParam = z.object({ id: z.uuid() });

// One answer for wrong, expired, revoked and used-up codes: nothing to probe.
const INVALID_CODE = {
  error: "join_code_invalid",
  message:
    "This code is not valid, has expired, or has been used up. Check it with your organisation.",
};

class JoinError extends Error {
  kind: "member" | "invalid";
  constructor(kind: "member" | "invalid") {
    super(kind);
    this.kind = kind;
  }
}

export async function membershipRoutes(app: FastifyInstance) {
  // ---- The signed-in user's organisation (null if they have none yet) ----
  app.get("/orgs/current", { preHandler: requireAuth }, async (req) => {
    const orgId = req.auth!.user.organizationId;
    if (!orgId) return { organization: null };
    const organization = await db.organization.findUnique({
      where: { id: orgId },
      select: { id: true, name: true },
    });
    return { organization };
  });

  // ---- Admin: create a join code for their own organisation ----
  app.post(
    "/orgs/current/join-codes",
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

      const parsed = createBody.safeParse(req.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }
      const { maxUses, expiresInDays } = parsed.data;
      const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const created = await db.joinCode.create({
            data: {
              organizationId: orgId,
              code: generateJoinCode(),
              maxUses,
              expiresAt,
              createdBy: actor.id,
            },
          });
          await audit({
            actorId: actor.id,
            action: "join_code.created",
            entityType: "join_code",
            entityId: created.id,
            metadata: { organizationId: orgId, maxUses, expiresInDays },
          });
          return reply.code(201).send({
            joinCode: {
              id: created.id,
              code: created.code,
              maxUses,
              usesCount: 0,
              expiresAt: expiresAt.toISOString(),
            },
          });
        } catch (err) {
          // Two codes can (very rarely) collide; try a new one.
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === "P2002"
          ) {
            continue;
          }
          throw err;
        }
      }
      throw new Error("Could not generate a unique join code.");
    },
  );

  // ---- Admin: active join codes of their own organisation ----
  app.get(
    "/orgs/current/join-codes",
    { preHandler: requireRole("admin") },
    async (req, reply) => {
      const orgId = req.auth!.user.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });

      const joinCodes = await db.joinCode.findMany({
        where: {
          organizationId: orgId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          code: true,
          maxUses: true,
          usesCount: true,
          expiresAt: true,
        },
      });
      return { joinCodes };
    },
  );

  // ---- Admin: revoke a join code (only one of their own organisation) ----
  app.post(
    "/orgs/current/join-codes/:id/revoke",
    {
      preHandler: requireRole("admin"),
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
    },
    async (req, reply) => {
      const actor = req.auth!.user;
      const orgId = actor.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });

      const params = idParam.safeParse(req.params);
      const notFound = {
        error: "not_found",
        message: "That join code was not found.",
      };
      if (!params.success) return reply.code(404).send(notFound);

      const result = await db.joinCode.updateMany({
        where: { id: params.data.id, organizationId: orgId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (result.count !== 1) return reply.code(404).send(notFound);

      await audit({
        actorId: actor.id,
        action: "join_code.revoked",
        entityType: "join_code",
        entityId: params.data.id,
        metadata: { organizationId: orgId },
      });
      return reply.code(204).send();
    },
  );

  // ---- Signed-in user without an organisation: join with a code ----
  app.post(
    "/me/join-organization",
    {
      preHandler: requireAuth,
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    },
    async (req, reply) => {
      const user = req.auth!.user;
      if (user.organizationId) {
        return reply.code(409).send({
          error: "already_member",
          message: "You already belong to an organisation.",
        });
      }

      const parsed = joinBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }

      const code = normalizeJoinCode(parsed.data.code);
      if (!code) return reply.code(404).send(INVALID_CODE);

      const record = await db.joinCode.findUnique({
        where: { code },
        include: { organization: true },
      });
      if (
        !record ||
        record.revokedAt ||
        record.expiresAt <= new Date() ||
        record.usesCount >= record.maxUses
      ) {
        return reply.code(404).send(INVALID_CODE);
      }

      try {
        await db.$transaction(async (tx) => {
          const moved = await tx.user.updateMany({
            where: { id: user.id, organizationId: null },
            data: { organizationId: record.organizationId },
          });
          if (moved.count !== 1) throw new JoinError("member");

          // One atomic statement: the last use can only be taken once.
          const claimed = await tx.$executeRaw`
            UPDATE join_code
            SET uses_count = uses_count + 1
            WHERE id = ${record.id}::uuid
              AND revoked_at IS NULL
              AND expires_at > now()
              AND uses_count < max_uses`;
          if (claimed !== 1) throw new JoinError("invalid");
        });
      } catch (err) {
        if (err instanceof JoinError) {
          if (err.kind === "member") {
            return reply.code(409).send({
              error: "already_member",
              message: "You already belong to an organisation.",
            });
          }
          return reply.code(404).send(INVALID_CODE);
        }
        throw err;
      }

      await audit({
        actorId: user.id,
        action: "membership.joined",
        entityType: "join_code",
        entityId: record.id,
        metadata: { organizationId: record.organizationId },
      });
      return {
        organization: { id: record.organization.id, name: record.organization.name },
      };
    },
  );
}