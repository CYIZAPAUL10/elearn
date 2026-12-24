import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
// On a host where the API has a public address, anyone could call it directly and invent
// the visitor address that rate limits rely on. With a key set, only the website gets in.
const OPEN_PATHS = new Set(["/api/health"]);
const digest = (value: string) => createHash("sha256").update(value).digest();
export function requireAccessKey(app: FastifyInstance, key: string | undefined) {
  if (!key) return;
  const expected = digest(key);
  app.addHook("onRequest", async (req, reply) => {
    if (OPEN_PATHS.has(req.url.split("?")[0]!)) return;
    const given = req.headers["x-api-key"];
    if (typeof given === "string" && timingSafeEqual(digest(given), expected)) return;
    return reply.code(403).send({
      error: "forbidden",
      message: "This address is used by the RATA Academy website. Please visit the website instead.",
    });
  });
}