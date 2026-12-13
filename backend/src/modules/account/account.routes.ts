import type { FastifyInstance } from "fastify";
import { audit } from "../../lib/audit";
import { requireAuth } from "../auth/auth.plugin";
import { NOT_FOUND } from "../content/access";
import { changeDisplayName } from "./account.service";
import { cleanDisplayName } from "./display-name";

export async function accountRoutes(app: FastifyInstance) {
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
}