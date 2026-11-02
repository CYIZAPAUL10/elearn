import fp from "fastify-plugin";
import type { FastifyInstance } from "fastify";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { env } from "../config/env";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export default fp(async (app: FastifyInstance) => {
  await app.register(helmet);
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: "1 minute",
  });

  // Browsers always send Origin on POST, PUT, PATCH and DELETE. Anything that
  // does not come from our own site is refused (CSRF layer 1; tokens in 1E).
  app.addHook("onRequest", async (req, reply) => {
    if (SAFE_METHODS.has(req.method)) return;
    if (req.headers.origin !== env.WEB_ORIGIN) {
      return reply.code(403).send({
        error: "bad_origin",
        message: "This request did not come from our website.",
      });
    }
  });
});