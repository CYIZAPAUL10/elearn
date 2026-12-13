import type { FastifyInstance } from "fastify";
import { env } from "../../config/env";
import { audit } from "../../lib/audit";
import { parseKeys } from "../at/keys";
import { requireAuth } from "../auth/auth.plugin";
import { NOT_FOUND } from "../content/access";
import { changeDisplayName } from "./account.service";
import { cleanDisplayName } from "./display-name";
import { buildExport } from "./export.service";

// Tests run many exports from one address, so the hourly limit applies outside tests only.
const EXPORT_LIMIT = process.env.VITEST ? 10_000 : 5;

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
}