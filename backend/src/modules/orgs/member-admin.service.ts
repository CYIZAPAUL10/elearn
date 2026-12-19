import type { Prisma, Role } from "@prisma/client";
import { db } from "../../lib/db";

export type Actor = { id: string; organizationId: string };
export type Fail = { ok: false; reason: "not_found" | "self" | "forbidden" };
export type RolesResult = { ok: true; changed: boolean; before: Role[]; after: Role[] } | Fail;
export type StatusResult = { ok: true; changed: boolean } | Fail;

export type Guarded = { ok: true; target: { id: string; status: string; roles: { role: Role }[] } } | Fail;

export const TX = { timeout: 20_000, maxWait: 10_000 };

// One change at a time per organisation. Then the acting admin must still be an active admin,
// so two admins cannot remove each other at the same moment.
export async function guard(
  tx: Prisma.TransactionClient,
  actor: Actor,
  targetId: string,
  anyStatus: boolean,
): Promise<Guarded> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${actor.organizationId}))`;

  const actorNow = await tx.user.findFirst({
    where: { id: actor.id, organizationId: actor.organizationId, status: "active", roles: { some: { role: "admin" } } },
    select: { id: true },
  });
  if (!actorNow) return { ok: false, reason: "forbidden" };

  const target = await tx.user.findFirst({
    where: {
      id: targetId,
      organizationId: actor.organizationId,
      status: anyStatus ? { in: ["active", "disabled"] } : "active",
    },
    include: { roles: true },
  });
  if (!target) return { ok: false, reason: "not_found" };
  return { ok: true, target };
}

export const endSessions = (tx: Prisma.TransactionClient, userId: string) =>
  tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });

// Sets the person's whole list of roles. Their sessions end, so the new roles apply at the next sign-in.
export async function changeRoles(actor: Actor, targetId: string, roles: Role[]): Promise<RolesResult> {
  if (actor.id === targetId) return { ok: false, reason: "self" };
  return db.$transaction(async (tx): Promise<RolesResult> => {
    const g = await guard(tx, actor, targetId, false);
    if (!g.ok) return g;
    const before = g.target.roles.map((r) => r.role).sort();
    const after = [...new Set(roles)].sort();
    if (before.join(",") === after.join(",")) return { ok: true, changed: false, before, after };

    await tx.userRole.deleteMany({ where: { userId: targetId } });
    await tx.userRole.createMany({ data: after.map((role) => ({ userId: targetId, role })) });
    await endSessions(tx, targetId);
    return { ok: true, changed: true, before, after };
  }, TX);
}

// Nothing is deleted. A disabled person cannot sign in, and every session of theirs ends at once.
export async function changeStatus(actor: Actor, targetId: string, to: "active" | "disabled"): Promise<StatusResult> {
  if (actor.id === targetId) return { ok: false, reason: "self" };
  return db.$transaction(async (tx): Promise<StatusResult> => {
    const g = await guard(tx, actor, targetId, true);
    if (!g.ok) return g;
    if (g.target.status === to) return { ok: true, changed: false };

    await tx.user.update({ where: { id: targetId }, data: { status: to } });
    if (to === "disabled") await endSessions(tx, targetId);
    return { ok: true, changed: true };
  }, TX);
}