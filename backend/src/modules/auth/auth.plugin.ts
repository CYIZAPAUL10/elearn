import fp from "fastify-plugin";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Role } from "@prisma/client";
import { env } from "../../config/env";
import { validateSession } from "./session.service";

export const SESSION_COOKIE = "sid";

export type AuthUser = {
  id: string;
  organizationId: string | null;
  displayName: string;
  roles: Role[];
};

declare module "fastify" {
  interface FastifyRequest {
    auth: { user: AuthUser; expiresAt: Date } | null;
  }
}

export function setSessionCookie(reply: FastifyReply, token: string) {
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60, // the server enforces the real expiry
  });
}

export default fp(async (app: FastifyInstance) => {
  app.decorateRequest("auth", null);

  app.addHook("onRequest", async (req) => {
    const token = req.cookies[SESSION_COOKIE];
    if (!token) return;
    const result = await validateSession(token);
    if (result) req.auth = { user: result.user, expiresAt: result.expiresAt };
  });
});

// Use as a route preHandler: deny by default.
export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  if (!req.auth) {
    return reply.code(401).send({
      error: "not_authenticated",
      message: "Please sign in to continue.",
    });
  }
}