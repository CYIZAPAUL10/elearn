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
  // True while the person still uses a temporary password chosen by an admin.
  mustChangePassword?: boolean;
};
declare module "fastify" {
  interface FastifyRequest {
    auth: { user: AuthUser; expiresAt: Date } | null;
  }
}
// A person with a temporary password may only look up who they are, sign out, and change the password.
const ALLOWED_WITH_TEMPORARY_PASSWORD = new Set([
  "/api/auth/me",
  "/api/auth/csrf",
  "/api/auth/logout",
  "/api/me/password",
]);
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
  app.addHook("onRequest", async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (!token) return;
    const result = await validateSession(token);
    if (!result) return;
    req.auth = { user: result.user, expiresAt: result.expiresAt };
    if (result.user.mustChangePassword) {
      const route = req.routeOptions?.url;
      if (route && !ALLOWED_WITH_TEMPORARY_PASSWORD.has(route)) {
        return reply.code(403).send({
          error: "password_change_required",
          message: "Choose a new password before you continue.",
        });
      }
    }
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