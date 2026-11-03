import { z } from "zod";
import type { Prisma, Role } from "@prisma/client";
import { db } from "../../lib/db";
import { audit } from "../../lib/audit";
import type { ImportRow } from "./csv";
import { issueInvitation } from "./invitations.service";

const ROLES: Role[] = ["learner", "instructor", "admin"];
const emailSchema = z.string().email().max(254);

export type RowError = { row: number; email: string; reason: string };

export async function processBulkImport(importId: string) {
  // Only one worker can claim a queued import.
  const claimed = await db.bulkImport.updateMany({
    where: { id: importId, status: "queued" },
    data: { status: "processing" },
  });
  if (claimed.count !== 1) return;

  const imp = await db.bulkImport.findUniqueOrThrow({ where: { id: importId } });

  try {
    const org = await db.organization.findUniqueOrThrow({
      where: { id: imp.organizationId },
    });
    const rows = imp.rows as unknown as ImportRow[];
    const errors: RowError[] = [];
    const seen = new Set<string>();
    let created = 0;

    for (const r of rows) {
      const email = r.email.trim().toLowerCase();
      const roleText = r.role.trim().toLowerCase() || "learner";
      const fail = (reason: string) =>
        errors.push({ row: r.row, email: r.email.trim().slice(0, 254), reason });

      if (!emailSchema.safeParse(email).success) {
        fail("The email address is not valid.");
        continue;
      }
      const role = ROLES.find((x) => x === roleText);
      if (!role) {
        fail("The role must be learner, instructor or admin.");
        continue;
      }
      if (seen.has(email)) {
        fail("This email address appears more than once in the file.");
        continue;
      }
      seen.add(email);

      const existing = await db.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (existing) {
        fail("Someone with this email address already has an account.");
        continue;
      }

      try {
        const invitation = await issueInvitation({
          organizationId: imp.organizationId,
          organizationName: org.name,
          actorId: imp.createdBy,
          email,
          roles: [role],
        });
        await audit({
          actorId: imp.createdBy,
          action: "invitation.created",
          entityType: "invitation",
          entityId: invitation.id,
          metadata: { organizationId: imp.organizationId, roles: [role], bulkImportId: imp.id },
        });
        created++;
      } catch {
        fail("The invitation email could not be sent.");
      }
    }

    await db.bulkImport.update({
      where: { id: importId },
      data: {
        status: "done",
        createdCount: created,
        errorCount: errors.length,
        errors: errors as unknown as Prisma.InputJsonValue,
        rows: [], // the email addresses are no longer needed once processed
        completedAt: new Date(),
      },
    });
    await audit({
      actorId: imp.createdBy,
      action: "bulk_import.completed",
      entityType: "bulk_import",
      entityId: imp.id,
      metadata: { organizationId: imp.organizationId, created, problems: errors.length },
    });
  } catch (err) {
    await db.bulkImport.update({
      where: { id: importId },
      data: { status: "failed", completedAt: new Date() },
    });
    throw err;
  }
}