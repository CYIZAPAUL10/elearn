import type { FastifyInstance } from "fastify";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { env } from "../../config/env";
import { db } from "../../lib/db";
import { audit } from "../../lib/audit";
import { BULK_IMPORT_QUEUE, getBoss } from "../../lib/queue";
import { requireRole } from "../auth/policy";
import { processBulkImport, type RowError } from "./bulk-import.service";
import { buildErrorReport, parseInviteCsv } from "./csv";

const body = z.object({ csv: z.string().min(1).max(250_000) });
const idParam = z.object({ id: z.uuid() });

export async function bulkImportRoutes(app: FastifyInstance) {
  app.post(
    "/orgs/current/bulk-imports",
    {
      preHandler: requireRole("admin"),
      bodyLimit: 300_000,
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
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

      const parsed = body.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: { file: ["Choose a CSV file to upload."] },
        });
      }
      const result = parseInviteCsv(parsed.data.csv);
      if ("error" in result) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: { file: [result.error] },
        });
      }

      const running = await db.bulkImport.findFirst({
        where: { organizationId: orgId, status: { in: ["queued", "processing"] } },
        select: { id: true },
      });
      if (running) {
        return reply.code(409).send({
          error: "import_running",
          message: "An import is already running. Wait until it has finished.",
        });
      }

      const record = await db.bulkImport.create({
        data: {
          organizationId: orgId,
          createdBy: actor.id,
          totalRows: result.rows.length,
          rows: result.rows as unknown as Prisma.InputJsonValue,
        },
      });

      try {
        if (env.JOBS_MODE === "inline") {
          // Not awaited: the admin gets an answer at once and the import carries on.
          void processBulkImport(record.id).catch((err) => req.log.error({ err }, "bulk import failed"));
        } else {
          const boss = await getBoss();
          await boss.send(BULK_IMPORT_QUEUE, { importId: record.id }, { retryLimit: 0 });
        }
      } catch (err) {
        req.log.error({ err }, "could not queue bulk import");
        await db.bulkImport.delete({ where: { id: record.id } });
        return reply.code(503).send({
          error: "queue_unavailable",
          message: "We could not start the import. Please try again in a few minutes.",
        });
      }

      await audit({
        actorId: actor.id,
        action: "bulk_import.created",
        entityType: "bulk_import",
        entityId: record.id,
        metadata: { organizationId: orgId, totalRows: record.totalRows },
      });
      return reply.code(202).send({
        import: { id: record.id, totalRows: record.totalRows },
      });
    },
  );

  app.get(
    "/orgs/current/bulk-imports",
    { preHandler: requireRole("admin") },
    async (req, reply) => {
      const orgId = req.auth!.user.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });

      const imports = await db.bulkImport.findMany({
        where: { organizationId: orgId },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          status: true,
          totalRows: true,
          createdCount: true,
          errorCount: true,
          createdAt: true,
          completedAt: true,
        },
      });
      return { imports };
    },
  );

  app.get(
    "/orgs/current/bulk-imports/:id/errors.csv",
    { preHandler: requireRole("admin") },
    async (req, reply) => {
      const orgId = req.auth!.user.organizationId;
      if (!orgId) return reply.code(403).send({ error: "forbidden" });

      const params = idParam.safeParse(req.params);
      const notFound = { error: "not_found", message: "No problem report was found." };
      if (!params.success) return reply.code(404).send(notFound);

      // Scoped by organisation: an admin can never read another NGO's report.
      const imp = await db.bulkImport.findFirst({
        where: { id: params.data.id, organizationId: orgId },
        select: { errors: true, errorCount: true },
      });
      if (!imp || imp.errorCount === 0 || !Array.isArray(imp.errors)) {
        return reply.code(404).send(notFound);
      }

      return reply
        .header("content-type", "text/csv; charset=utf-8")
        .header("content-disposition", 'attachment; filename="invitation-import-problems.csv"')
        .header("cache-control", "no-store")
        .send(buildErrorReport(imp.errors as unknown as RowError[]));
    },
  );
}