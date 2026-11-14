import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../../lib/db";
import { requireAuth } from "../auth/auth.plugin";
import { prefsSchema, rowToPrefs } from "./preferences";

export async function preferenceRoutes(app: FastifyInstance) {
  // Everything here is about the signed-in person's own row, never anyone else's.
  app.get("/me/preferences", { preHandler: requireAuth }, async (req) => {
    const row = await db.displayPreference.findUnique({ where: { userId: req.auth!.user.id } });
    return { preferences: row ? rowToPrefs(row) : null };
  });

  app.post(
    "/me/preferences",
    { preHandler: requireAuth, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const parsed = prefsSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "validation_failed",
          fields: z.flattenError(parsed.error).fieldErrors,
        });
      }
      const userId = req.auth!.user.id;
      await db.displayPreference.upsert({
        where: { userId },
        create: { userId, ...parsed.data },
        update: parsed.data,
      });
      return { preferences: parsed.data };
    },
  );

  app.post("/me/preferences/reset", { preHandler: requireAuth }, async (req, reply) => {
    await db.displayPreference.deleteMany({ where: { userId: req.auth!.user.id } });
    return reply.code(204).send();
  });
}