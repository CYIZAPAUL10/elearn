import { describe, expect, it } from "vitest";
import { runCleanup, shouldRemove, type Asset, type CleanupDeps } from "../src/modules/media/cleanup";

const NOW = new Date("2026-12-07T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600_000);
const asset = (over: Partial<Asset>): Asset => ({
  id: "a1", courseId: "c1", kind: "image", publicId: "elearn/c1/a1", status: "ready", createdAt: hoursAgo(1000), ...over,
});

describe("which media is removed", () => {
  it("removes pending uploads only after 24 hours", () => {
    expect(shouldRemove(asset({ status: "pending", createdAt: hoursAgo(23) }), false, NOW)).toBe(false);
    expect(shouldRemove(asset({ status: "pending", createdAt: hoursAgo(25) }), false, NOW)).toBe(true);
  });
  it("never removes media a lesson still uses", () => {
    expect(shouldRemove(asset({ createdAt: hoursAgo(5000) }), true, NOW)).toBe(false);
  });
  it("keeps unused ready media for 7 days, then removes it", () => {
    expect(shouldRemove(asset({ createdAt: hoursAgo(24 * 6) }), false, NOW)).toBe(false);
    expect(shouldRemove(asset({ createdAt: hoursAgo(24 * 8) }), false, NOW)).toBe(true);
  });
  it("ignores unknown statuses", () => {
    expect(shouldRemove(asset({ status: "other", createdAt: hoursAgo(5000) }), false, NOW)).toBe(false);
  });
    it("removes refused uploads at once", () => {
    expect(shouldRemove(asset({ status: "refused", createdAt: hoursAgo(0) }), false, NOW)).toBe(true);
  });
});

function deps(assets: Asset[], used: string[], destroyOk: (a: Asset) => boolean = () => true) {
  const removed: string[] = [];
  const destroyed: string[] = [];
  const d: CleanupDeps = {
    listCandidates: async () => assets,
    isReferenced: async (a) => used.includes(a.id),
    destroy: async (a) => {
      destroyed.push(a.id);
      return destroyOk(a);
    },
    remove: async (a) => {
      removed.push(a.id);
    },
  };
  return { d, removed, destroyed };
}

describe("the cleanup run", () => {
  it("removes orphans, keeps used media and counts both", async () => {
    const { d, removed } = deps(
      [asset({ id: "orphan" }), asset({ id: "used" }), asset({ id: "stale", status: "pending", createdAt: hoursAgo(30) })],
      ["used"],
    );
    expect(await runCleanup(d, NOW)).toEqual({ removed: 2, kept: 1, failed: 0 });
    expect(removed.sort()).toEqual(["orphan", "stale"]);
  });
  it("keeps the database row when Cloudinary still has the file, so the next run retries", async () => {
    const { d, removed } = deps([asset({ id: "x" })], [], () => false);
    expect(await runCleanup(d, NOW)).toEqual({ removed: 0, kept: 0, failed: 1 });
    expect(removed).toEqual([]);
  });
  it("does not stop the run when one asset throws", async () => {
    const { d, removed } = deps([asset({ id: "bad" }), asset({ id: "good" })], []);
    const destroy = d.destroy;
    d.destroy = async (a) => {
      if (a.id === "bad") throw new Error("network");
      return destroy(a);
    };
    expect(await runCleanup(d, NOW)).toEqual({ removed: 1, kept: 0, failed: 1 });
    expect(removed).toEqual(["good"]);
  });
});