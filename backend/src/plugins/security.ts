import fp from "fastify-plugin";
import type { FastifyInstance } from "fastify";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { env } from "../config/env";
import { isValidCsrfToken } from "../lib/csrf";
import { SESSION_COOKIE } from "../modules/auth/auth.plugin";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const PERMISSIONS_POLICY =
  "camera=(), microphone=(), geolocation=(), payment=(), usb=()";

export default fp(async (app: FastifyInstance) => {
  await app.register(helmet);
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: "1 minute",
  });

  app.addHook("onRequest", async (req, reply) => {
    reply.header("permissions-policy", PERMISSIONS_POLICY);
    if (SAFE_METHODS.has(req.method)) return;

    // Layer 1: the request must come from our own site.
    if (req.headers.origin !== env.WEB_ORIGIN) {
      return reply.code(403).send({
        error: "bad_origin",
        message: "This request did not come from our website.",
      });
    }

    // Layer 2: with a session, the request must also carry that session's token.
    const sid = req.cookies[SESSION_COOKIE];
    if (sid && !isValidCsrfToken(sid, req.headers["x-csrf-token"])) {
      return reply.code(403).send({
        error: "csrf_failed",
        message: "This request could not be verified. Reload the page and try again.",
      });
    }
  });
    // API answers are personal. No browser, proxy or CDN may keep a copy.
  app.addHook("onSend", async (_req, reply, payload) => {
    if (!reply.hasHeader("cache-control")) reply.header("cache-control", "no-store");
    return payload;
  });
});