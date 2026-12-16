import { env } from "../../config/env";
import { db } from "../../lib/db";
import { coverUrl } from "./cloudinary";
// Turns the cover picture ids of some courses into delivery addresses.
// An id only counts when it is a ready image of that same course. Anything else is ignored,
// so a course without a valid cover simply shows its icon.
export async function coverUrlsFor(
  courses: { id: string; coverAssetId: string | null }[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const cloud = env.CLOUDINARY_CLOUD_NAME;
  const wanted = courses.filter((c) => c.coverAssetId);
  if (!cloud || wanted.length === 0) return out;
  const assets = await db.mediaAsset.findMany({
    where: { id: { in: wanted.map((c) => c.coverAssetId!) }, kind: "image", status: "ready" },
    select: { id: true, courseId: true, publicId: true },
  });
  const byId = new Map(assets.map((a) => [a.id, a]));
  for (const c of wanted) {
    const a = byId.get(c.coverAssetId!);
    if (a && a.courseId === c.id) out.set(c.id, coverUrl(cloud, a.publicId));
  }
  return out;
}