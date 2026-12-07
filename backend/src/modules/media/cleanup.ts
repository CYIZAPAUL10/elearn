export const PENDING_GRACE_MS = 24 * 60 * 60 * 1000; // signed but never confirmed
export const READY_GRACE_MS = 7 * 24 * 60 * 60 * 1000; // confirmed but not used by any lesson

export type Asset = {
  id: string;
  courseId: string;
  kind: "image" | "video";
  publicId: string;
  status: string;
  createdAt: Date;
};

export type CleanupDeps = {
  // Assets old enough to be considered (the pending grace period at least).
  listCandidates(olderThan: Date): Promise<Asset[]>;
  // Does any lesson in the asset's course still refer to it?
  isReferenced(asset: Asset): Promise<boolean>;
  // Deletes the file from Cloudinary. True when it is gone (including "not found").
  destroy(asset: Asset): Promise<boolean>;
  // Deletes the database row.
  remove(asset: Asset): Promise<void>;
};

export type CleanupResult = { removed: number; kept: number; failed: number };

// Pure rule: should this asset be removed now?
export function shouldRemove(asset: Asset, referenced: boolean, now: Date): boolean {
  const age = now.getTime() - asset.createdAt.getTime();
  if (asset.status === "pending") return age >= PENDING_GRACE_MS;
  if (asset.status === "ready") return !referenced && age >= READY_GRACE_MS;
  if (asset.status === "refused") return true;
  return false;
}

export async function runCleanup(deps: CleanupDeps, now: Date): Promise<CleanupResult> {
  const result: CleanupResult = { removed: 0, kept: 0, failed: 0 };
  const candidates = await deps.listCandidates(new Date(now.getTime() - PENDING_GRACE_MS));
  for (const asset of candidates) {
    try {
      // Pending files are never shown to anyone, so they need no reference check.
      const referenced = asset.status === "ready" ? await deps.isReferenced(asset) : false;
      if (!shouldRemove(asset, referenced, now)) {
        result.kept += 1;
        continue;
      }
      // The row is removed only after the file is really gone, so a failure is retried next run.
      if (!(await deps.destroy(asset))) {
        result.failed += 1;
        continue;
      }
      await deps.remove(asset);
      result.removed += 1;
    } catch {
      result.failed += 1;
    }
  }
  return result;
}