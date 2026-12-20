import { env } from "../../config/env";
import { db } from "../../lib/db";
import { PENDING_GRACE_MS, runCleanup, type Asset, type CleanupDeps } from "./cleanup";
import { destroyAsset, type Kind } from "./cloudinary";

export const MEDIA_CLEANUP_QUEUE = "media-cleanup";

function cloudConfig() {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = env;
  return cloud && key && secret ? { cloud, key, secret } : null;
}

async function destroyOnCloudinary(a: { kind: string; publicId: string }): Promise<boolean> {
  const cfg = cloudConfig();
  return cfg ? destroyAsset(cfg, a.kind as Kind, a.publicId) : false;
}

// Used by the confirm route when it refuses a file: delete the file, then the row.
// If Cloudinary cannot be reached the row stays as "refused" and the nightly job retries.
export async function discardRefused(a: { id: string; kind: string; publicId: string }): Promise<void> {
  if (await destroyOnCloudinary(a)) await db.mediaAsset.delete({ where: { id: a.id } });
  else await db.mediaAsset.update({ where: { id: a.id }, data: { status: "refused" } });
}

// Stored lesson content refers to media by its id, so a plain text search is enough.
// Deleted and draft lessons count as references, because they can come back.
async function isReferenced(a: Asset): Promise<boolean> {
  const cover = await db.course.findFirst({ where: { id: a.courseId, coverAssetId: a.id }, select: { id: true } });
  if (cover) return true;
  const designed = await db.course.findFirst({ where: { id: a.courseId }, select: { certificateDesign: true } });
  if (designed && JSON.stringify(designed.certificateDesign ?? null).includes(a.id)) return true;
  const issued = await db.$queryRaw<{ n: number }[]>`SELECT 1 AS n FROM certificate WHERE course_id = ${a.courseId}::uuid AND design::text LIKE ${"%" + a.id + "%"} LIMIT 1`;
  if (issued.length > 0) return true;
  const lessons = await db.lesson.findMany({
    where: { module: { courseId: a.courseId } },
    select: { body: true, publishedBody: true },
  });
  return lessons.some((l) => JSON.stringify([l.body, l.publishedBody]).includes(a.id));
}

const deps: CleanupDeps = {
  listCandidates: async (olderThan) => {
    const rows = await db.mediaAsset.findMany({
      where: {
        OR: [{ status: "refused" }, { status: { in: ["pending", "ready"] }, createdAt: { lte: olderThan } }],
      },
      orderBy: { createdAt: "asc" },
      take: 200,
    });
    return rows.map((r) => ({
      id: r.id,
      courseId: r.courseId,
      kind: r.kind as "image" | "video",
      publicId: r.publicId,
      status: r.status,
      createdAt: r.createdAt,
    }));
  },
  isReferenced,
  destroy: destroyOnCloudinary,
  remove: async (a) => {
    await db.mediaAsset.delete({ where: { id: a.id } });
  },
};

export const runMediaCleanup = () => runCleanup(deps, new Date());
export { PENDING_GRACE_MS };