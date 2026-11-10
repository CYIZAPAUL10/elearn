import { db } from "../../lib/db";

// This platform serves one NGO: the oldest organisation. New accounts join it
// automatically while its autoJoin setting is on. Membership is not course
// access: enrollment decides that.
export async function autoJoinOrganizationId(): Promise<string | null> {
  const org = await db.organization.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true, autoJoin: true },
  });
  return org?.autoJoin ? org.id : null;
}