import { audit } from "../../lib/audit";
import { db } from "../../lib/db";

export type EnrollResult = {
  enrolled: number;
  reactivated: number;
  alreadyEnrolled: number;
  notMembers: number;
};

// Enrols people of the course's own organisation. Safe to repeat, and safe if two admins do it at once:
// the database allows one enrolment per person and course, and a lost race counts as "already enrolled".
export async function enrollUsers(
  actorId: string,
  course: { id: string; organizationId: string },
  userIds: string[],
): Promise<EnrollResult> {
  const wanted = [...new Set(userIds)];
  const members = await db.user.findMany({
    where: { id: { in: wanted }, organizationId: course.organizationId, status: "active" },
    select: { id: true },
  });
  const memberIds = members.map((m) => m.id);
  const existing = await db.enrollment.findMany({
    where: { courseId: course.id, userId: { in: memberIds } },
    select: { id: true, userId: true, status: true },
  });
  const known = new Set(existing.map((e) => e.userId));
  const fresh = memberIds.filter((id) => !known.has(id));
  const dormant = existing.filter((e) => e.status !== "active");

  let enrolled = 0;
  if (fresh.length > 0) {
    const made = await db.enrollment.createMany({
      data: fresh.map((userId) => ({ userId, courseId: course.id, enrolledBy: actorId })),
      skipDuplicates: true,
    });
    enrolled = made.count;
  }
  let reactivated = 0;
  if (dormant.length > 0) {
    const back = await db.enrollment.updateMany({
      where: { id: { in: dormant.map((e) => e.id) }, status: { not: "active" } },
      data: { status: "active", enrolledBy: actorId },
    });
    reactivated = back.count;
  }

  if (enrolled > 0) {
    await audit({
      actorId,
      action: "enrollment.created",
      entityType: "course",
      entityId: course.id,
      metadata: { requested: fresh, created: enrolled },
    });
  }
  if (reactivated > 0) {
    await audit({
      actorId,
      action: "enrollment.reactivated",
      entityType: "course",
      entityId: course.id,
      metadata: { userIds: dormant.map((e) => e.userId), reactivated },
    });
  }

  return {
    enrolled,
    reactivated,
    alreadyEnrolled: memberIds.length - enrolled - reactivated,
    notMembers: wanted.length - memberIds.length,
  };
}