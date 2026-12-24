import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { env } from "../../config/env";
import { audit } from "../../lib/audit";
import { db } from "../../lib/db";
import { CERTIFICATE_QUEUE, getBoss } from "../../lib/queue";
import { loadCompletion } from "./completion";
import { DEFAULT_DESIGN, parseStoredDesign } from "./design";

// 24 random bytes: 192 bits, more than the 128 the TRD asks for.
export const newCode = () => randomBytes(24).toString("base64url");

export type IssueResult = "issued" | "exists" | "not_complete" | "not_found" | "disabled";

// Safe to run any number of times, even at the same moment: the database allows one active
// certificate per enrollment, and whichever run loses the race reports "exists".
export async function issueCertificate(enrollmentId: string): Promise<IssueResult> {
  const e = await db.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { user: true, course: { include: { organization: true } } },
  });
  if (!e || e.status !== "active") return "not_found";
  if (!e.course.certificateEnabled) return "disabled";
  if (!(await loadCompletion(e.userId, e.courseId)).complete) return "not_complete";
  if (await db.certificate.findFirst({ where: { enrollmentId, supersededAt: null }, select: { id: true } })) {
    return "exists";
  }
  try {
    const c = await db.certificate.create({
      data: {
        enrollmentId,
        userId: e.userId,
        courseId: e.courseId,
        organizationId: e.course.organizationId,
        code: newCode(),
        recipientName: e.user.displayName,
        courseTitle: e.course.title,
        organizationName: e.course.organization.name,
        design: (parseStoredDesign(e.course.certificateDesign) ?? DEFAULT_DESIGN) as unknown as Prisma.InputJsonValue,
        issuedAt: new Date(),
      },
    });
    await audit({
      actorId: null,
      action: "certificate.issued",
      entityType: "certificate",
      entityId: c.id,
      metadata: { enrollmentId, courseId: e.courseId },
    });
    return "issued";
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return "exists";
    throw err;
  }
}

// Called after a lesson is completed or a quiz is passed. It never fails the request that called it.
export async function queueCertificateIfComplete(userId: string, courseId: string): Promise<void> {
  try {
    const e = await db.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
    if (!e || e.status !== "active") return;
    const course = await db.course.findUnique({ where: { id: courseId }, select: { certificateEnabled: true } });
    if (!course?.certificateEnabled) return;
    if (await db.certificate.findFirst({ where: { enrollmentId: e.id, supersededAt: null }, select: { id: true } })) {
      return;
    }
    if (!(await loadCompletion(userId, courseId)).complete) return;
    if (process.env.VITEST) return; // tests call issueCertificate directly and do not open a job queue
    if (env.JOBS_MODE === "inline") {
      await issueCertificate(e.id);
      return;
    }
    const boss = await getBoss();
    await boss.send(CERTIFICATE_QUEUE, { enrollmentId: e.id }, { retryLimit: 3 });
  } catch (err) {
    console.error("Could not queue a certificate", err);
  }
}

// A name change issues a new certificate with the new name and marks the old one superseded.
export async function reissueForNameChange(userId: string): Promise<number> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return 0;
  const stale = await db.certificate.findMany({
    where: { userId, supersededAt: null, recipientName: { not: user.displayName } },
  });
  let reissued = 0;
  for (const c of stale) {
    const made = await db.$transaction(async (tx) => {
      const marked = await tx.certificate.updateMany({
        where: { id: c.id, supersededAt: null },
        data: { supersededAt: new Date() },
      });
      if (marked.count === 0) return null;
      return tx.certificate.create({
        data: {
          enrollmentId: c.enrollmentId,
          userId: c.userId,
          courseId: c.courseId,
          organizationId: c.organizationId,
          code: newCode(),
          recipientName: user.displayName,
          courseTitle: c.courseTitle,
          organizationName: c.organizationName,
          design: c.design === null ? Prisma.DbNull : (c.design as Prisma.InputJsonValue),
          issuedAt: c.issuedAt,
          verificationEnabled: c.verificationEnabled,
        },
      });
    });
    if (made) {
      reissued += 1;
      await audit({
        actorId: userId,
        action: "certificate.reissued",
        entityType: "certificate",
        entityId: made.id,
        metadata: { replaced: c.id },
      });
    }
  }
  return reissued;
}
// A safety net for lost or failed jobs: finds active enrolments that have no current certificate
// and issues one wherever the course is in fact complete. Safe to run at any time and any number of times.
export async function issueMissingCertificates(opts: { courseId?: string } = {}) {
  let checked = 0;
  let issued = 0;
  let after = "";
  for (;;) {
    const batch = await db.enrollment.findMany({
      where: {
        status: "active",
        ...(opts.courseId ? { courseId: opts.courseId } : {}),
        ...(after ? { id: { gt: after } } : {}),
      },
      orderBy: { id: "asc" },
      take: 200,
      select: { id: true },
    });
    if (batch.length === 0) break;
    after = batch[batch.length - 1]!.id;
    const have = new Set(
      (
        await db.certificate.findMany({
          where: { enrollmentId: { in: batch.map((b) => b.id) }, supersededAt: null },
          select: { enrollmentId: true },
        })
      ).map((c) => c.enrollmentId),
    );
    for (const e of batch) {
      checked += 1;
      if (have.has(e.id)) continue;
      try {
        if ((await issueCertificate(e.id)) === "issued") issued += 1;
      } catch (err) {
        console.error(`Certificate sweep failed for enrollment ${e.id}`, err);
      }
    }
  }
  return { checked, issued };
}