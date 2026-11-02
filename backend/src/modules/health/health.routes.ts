import type { FastifyInstance } from "fastify";
import { db } from "../../lib/db";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({ status: "ok" }));

  app.get("/health/db", async () => {
    await db.$queryRaw`SELECT 1`;
    return { status: "ok" };
  });
}