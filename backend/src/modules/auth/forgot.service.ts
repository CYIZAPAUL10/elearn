import { env } from "../../config/env";
import { audit } from "../../lib/audit";
import { db } from "../../lib/db";
import { sendEmail } from "../../lib/email";
import { newResetCode } from "./reset-code";
import { resetEmail } from "./reset.email";
import { hashToken } from "./session.service";

const CODE_MINUTES = 60;
const HOUR_MS = 60 * 60 * 1000;
// Stops anyone from filling a person's inbox, or using up the daily email allowance.
const MAX_EMAILS_PER_HOUR = 3;
const REQUESTED = "password.reset_requested";

/**
 * Sends a reset link to the address already saved on the account, never to one typed in.
 * The route does not wait for this and answers everyone the same way, so nobody can
 * use the form to find out who has an account.
 */
export async function sendPasswordReset(identifier: string): Promise<void> {
  const user = await db.user.findFirst({
    where: { OR: [{ email: identifier }, { username: identifier }], status: "active" },
    select: { id: true, email: true, displayName: true, passwordHash: true },
  });
  if (!user?.email) return;

  const recent = await db.auditLog.count({
    where: {
      entityType: "user",
      entityId: user.id,
      action: REQUESTED,
      createdAt: { gt: new Date(Date.now() - HOUR_MS) },
    },
  });
  if (recent >= MAX_EMAILS_PER_HOUR) return;
  await audit({ action: REQUESTED, entityType: "user", entityId: user.id });

  let code: string | null = null;
  if (user.passwordHash) {
    const fresh = newResetCode();
    await db.passwordResetCode.create({
      data: {
        userId: user.id,
        codeHash: hashToken(fresh.raw),
        expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000),
        createdBy: user.id, // asked for by the person, not made by an admin
      },
    });
    code = fresh.display;
  }

  await sendEmail({
    to: user.email,
    ...resetEmail({
      displayName: user.displayName,
      webOrigin: env.WEB_ORIGIN,
      code,
      minutes: CODE_MINUTES,
    }),
  });
}
