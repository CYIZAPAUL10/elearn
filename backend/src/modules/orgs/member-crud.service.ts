import { Prisma, type Role } from "@prisma/client";
import { db } from "../../lib/db";
import { changeDisplayName } from "../account/account.service";
import { TX, endSessions, guard, type Actor, type Fail } from "./member-admin.service";
export const FORMER_NAME = "Former member";
export type Conflict = { ok: false; reason: "conflict"; field: "email" | "username" };
export type NoSignIn = { ok: false; reason: "no_sign_in" };
export type MemberFail = Fail | Conflict | NoSignIn;
export type MemberSummary = {
  id: string;
  displayName: string;
  email: string | null;
  username: string | null;
  roles: Role[];
};
export type CreateInput = {
  displayName: string;
  email?: string;
  username?: string;
  passwordHash: string;
  roles: Role[];
};
export type DetailsInput = { displayName?: string; email?: string | null; username?: string | null };
function conflictFrom(err: unknown): Conflict | null {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") return null;
  const target = String((err.meta as { target?: unknown } | undefined)?.target ?? "");
  return { ok: false, reason: "conflict", field: target.includes("username") ? "username" : "email" };
}
// One change at a time per organisation, and the acting admin must still be an active admin.
async function actorIsAdmin(tx: Prisma.TransactionClient, actor: Actor): Promise<boolean> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${actor.organizationId}))`;
  const found = await tx.user.findFirst({
    where: { id: actor.id, organizationId: actor.organizationId, status: "active", roles: { some: { role: "admin" } } },
    select: { id: true },
  });
  return found !== null;
}
// The admin chooses a temporary password. The person must replace it at first sign-in.
export async function createMember(
  actor: Actor,
  input: CreateInput,
): Promise<{ ok: true; member: MemberSummary } | Fail | Conflict> {
  try {
    return await db.$transaction(async (tx): Promise<{ ok: true; member: MemberSummary } | Fail> => {
      if (!(await actorIsAdmin(tx, actor))) return { ok: false, reason: "forbidden" };
      const roles = [...new Set(input.roles)];
      const user = await tx.user.create({
        data: {
          organizationId: actor.organizationId,
          displayName: input.displayName,
          email: input.email,
          username: input.username,
          passwordHash: input.passwordHash,
          mustChangePassword: true,
          roles: { create: roles.map((role) => ({ role })) },
          identities: { create: { provider: "password", providerSubject: (input.email ?? input.username)! } },
        },
        include: { roles: true },
      });
      return {
        ok: true,
        member: {
          id: user.id,
          displayName: user.displayName,
          email: user.email,
          username: user.username,
          roles: user.roles.map((r) => r.role),
        },
      };
    }, TX);
  } catch (err) {
    const c = conflictFrom(err);
    if (c) return c;
    throw err;
  }
}
export type DetailsResult =
  | { ok: true; changed: boolean; signInChanged: boolean; nameChanged: boolean; certificatesReissued: number }
  | MemberFail;
// Name, email and username. A new email or username signs the person out everywhere.
export async function updateMemberDetails(actor: Actor, targetId: string, input: DetailsInput): Promise<DetailsResult> {
  if (actor.id === targetId) return { ok: false, reason: "self" };
  let signInChanged = false;
  try {
    const step = await db.$transaction(async (tx): Promise<{ ok: true; currentName: string } | MemberFail> => {
      const g = await guard(tx, actor, targetId, true);
      if (!g.ok) return g;
      const t = await tx.user.findUniqueOrThrow({ where: { id: targetId } });
      const email = input.email === undefined ? t.email : input.email;
      const username = input.username === undefined ? t.username : input.username;
      if (!email && !username) return { ok: false, reason: "no_sign_in" };
      const data: Prisma.UserUpdateInput = {};
      if (email !== t.email) {
        data.email = email;
        data.emailVerifiedAt = null; // the new address has not been confirmed
      }
      if (username !== t.username) data.username = username;
      if (Object.keys(data).length > 0) {
        await tx.user.update({ where: { id: targetId }, data });
        // The password sign-in follows the sign-in name.
        await tx.authIdentity.updateMany({
          where: { userId: targetId, provider: "password" },
          data: { providerSubject: (email ?? username) as string },
        });
        await endSessions(tx, targetId);
        signInChanged = true;
      }
      return { ok: true, currentName: t.displayName };
    }, TX);
    if (!step.ok) return step;
    let nameChanged = false;
    let certificatesReissued = 0;
    if (input.displayName !== undefined && input.displayName !== step.currentName) {
      const r = await changeDisplayName(targetId, input.displayName);
      if (r?.changed) {
        nameChanged = true;
        certificatesReissued = r.certificatesReissued;
      }
    }
    return { ok: true, changed: signInChanged || nameChanged, signInChanged, nameChanged, certificatesReissued };
  } catch (err) {
    const c = conflictFrom(err);
    if (c) return c;
    throw err;
  }
}
// The admin sets a temporary password. The person is signed out everywhere and must choose their own.
export async function setMemberPassword(
  actor: Actor,
  targetId: string,
  passwordHash: string,
): Promise<{ ok: true } | Fail> {
  if (actor.id === targetId) return { ok: false, reason: "self" };
  return db.$transaction(async (tx): Promise<{ ok: true } | Fail> => {
    const g = await guard(tx, actor, targetId, true);
    if (!g.ok) return g;
    const t = await tx.user.findUniqueOrThrow({ where: { id: targetId } });
    await tx.user.update({ where: { id: targetId }, data: { passwordHash, mustChangePassword: true } });
    const subject = t.email ?? t.username;
    if (subject) {
      await tx.authIdentity.upsert({
        where: { provider_providerSubject: { provider: "password", providerSubject: subject } },
        create: { userId: targetId, provider: "password", providerSubject: subject },
        update: {},
      });
    }
    await tx.passwordResetCode.updateMany({ where: { userId: targetId, usedAt: null }, data: { usedAt: new Date() } });
    await endSessions(tx, targetId);
    return { ok: true };
  }, TX);
}
// POLICY (decided by the NGO): the person's details go, their learning record stays under a neutral name.
// Progress, quiz attempts, enrolments and certificates are kept. A certificate keeps its printed name
// (to be confirmed by the NGO's legal adviser, as for a learner who deletes their own account).
// The row stays as an empty shell because courses, uploads and certificates point to it.
export async function removeMember(actor: Actor, targetId: string): Promise<{ ok: true } | Fail> {
  if (actor.id === targetId) return { ok: false, reason: "self" };
  return db.$transaction(async (tx): Promise<{ ok: true } | Fail> => {
    const g = await guard(tx, actor, targetId, true);
    if (!g.ok) return g;
    const user = await tx.user.findUniqueOrThrow({ where: { id: targetId } });
    await tx.session.deleteMany({ where: { userId: targetId } });
    await tx.displayPreference.deleteMany({ where: { userId: targetId } });
    await tx.userAtProfile.deleteMany({ where: { userId: targetId } });
    await tx.passwordResetCode.deleteMany({ where: { userId: targetId } });
    await tx.authIdentity.deleteMany({ where: { userId: targetId } });
    await tx.userRole.deleteMany({ where: { userId: targetId } });
    if (user.email) {
      await tx.invitation.deleteMany({ where: { email: { equals: user.email, mode: "insensitive" } } });
    }
    await tx.user.update({
      where: { id: targetId },
      data: {
        email: null,
        emailVerifiedAt: null,
        username: null,
        passwordHash: null,
        displayName: FORMER_NAME,
        lastLoginAt: null,
        mustChangePassword: false,
        status: "deleted",
      },
    });
    return { ok: true };
  }, TX);
}