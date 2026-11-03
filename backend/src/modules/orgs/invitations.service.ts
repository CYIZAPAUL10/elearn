import type { Role } from "@prisma/client";
import { db } from "../../lib/db";
import { env } from "../../config/env";
import { sendEmail } from "../../lib/email";
import { generateToken, hashToken } from "../auth/session.service";
import { invitationEmail } from "./invitation.email";

export const INVITE_DAYS = 14;

export async function issueInvitation(p: {
  organizationId: string;
  organizationName: string;
  actorId: string;
  email: string;
  roles: Role[];
}) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);

  // One live invitation per email: older unused ones are closed.
  const invitation = await db.$transaction(async (tx) => {
    await tx.invitation.updateMany({
      where: {
        organizationId: p.organizationId,
        email: p.email,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { expiresAt: new Date() },
    });
    return tx.invitation.create({
      data: {
        organizationId: p.organizationId,
        email: p.email,
        roles: p.roles,
        tokenHash: hashToken(token),
        expiresAt,
        createdBy: p.actorId,
      },
    });
  });

  const link = `${env.WEB_ORIGIN}/invite/${token}`;
  try {
    await sendEmail({
      to: p.email,
      ...invitationEmail({
        organizationName: p.organizationName,
        link,
        roles: p.roles,
        days: INVITE_DAYS,
      }),
    });
  } catch (err) {
    await db.invitation.delete({ where: { id: invitation.id } });
    throw err;
  }
  return invitation;
}