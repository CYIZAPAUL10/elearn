import { createHash, randomBytes } from "node:crypto";
import type { Role } from "@prisma/client";
import { db } from "../../lib/db";

const SLIDING_MS = 8 * 60 * 60 * 1000; // 8 hours, renewed on activity
const ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days, never extended
const TOUCH_AFTER_MS = 60 * 1000; // write to the database at most once a minute

export function generateToken() {
  return randomBytes(32).toString("base64url");
}

// Only the hash is stored, so a database leak does not expose live sessions.
export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, userAgent?: string) {
  const token = generateToken();
  const now = Date.now();
  await db.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(now + SLIDING_MS),
      absoluteExpiresAt: new Date(now + ABSOLUTE_MS),
      userAgent: userAgent?.slice(0, 255),
    },
  });
  return token;
}

export async function validateSession(token: string) {
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { roles: true } } },
  });
  if (!session) return null;

  const now = new Date();
  if (session.revokedAt) return null;
  if (session.expiresAt <= now || session.absoluteExpiresAt <= now) return null;
  if (session.user.status !== "active") return null;

  const expiresAt = new Date(
    Math.min(now.getTime() + SLIDING_MS, session.absoluteExpiresAt.getTime()),
  );

  if (now.getTime() - session.lastSeenAt.getTime() > TOUCH_AFTER_MS) {
    await db.session.update({
      where: { id: session.id },
      data: { lastSeenAt: now, expiresAt },
    });
  }

  return {
    sessionId: session.id,
    expiresAt,
    user: {
      id: session.user.id,
      organizationId: session.user.organizationId,
      displayName: session.user.displayName,
      mustChangePassword: session.user.mustChangePassword,
      roles: session.user.roles.map((r) => r.role) as Role[],
    },
  };
}

export async function revokeSession(token: string) {
  await db.session.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// Used on password change, role change and account disable (TRD 5.1).
export async function revokeAllSessions(userId: string) {
  await db.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}