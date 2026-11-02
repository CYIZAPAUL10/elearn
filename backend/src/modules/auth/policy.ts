import type { FastifyReply, FastifyRequest } from "fastify";
import type { Role } from "@prisma/client";
import type { AuthUser } from "./auth.plugin";

export function hasAnyRole(user: AuthUser, roles: Role[]) {
  return user.roles.some((r) => roles.includes(r));
}

// Route guard. Effective permissions are the union of the user's roles.
export function requireRole(...roles: Role[]) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.auth) {
      return reply.code(401).send({
        error: "not_authenticated",
        message: "Please sign in to continue.",
      });
    }
    if (!hasAnyRole(req.auth.user, roles)) {
      return reply.code(403).send({
        error: "forbidden",
        message: "You do not have permission to do this.",
      });
    }
  };
}