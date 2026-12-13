import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "../src/lib/db";
import { changeDisplayName } from "../src/modules/account/account.service";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const RUN = process.env.AUTHZ_MATRIX === "1";

describe.skipIf(!RUN)("account", () => {
  let userId = "";

  beforeAll(async () => {
    const u = await db.user.create({
      data: { displayName: "Throwaway Person", email: `throwaway-${Date.now()}@example.test` },
    });
    userId = u.id;
  });

  afterAll(async () => {
    if (userId) await db.user.deleteMany({ where: { id: userId } });
  });

  it("changes the name", async () => {
    expect(await changeDisplayName(userId, "New Name")).toEqual({ changed: true, certificatesReissued: 0 });
    expect((await db.user.findUniqueOrThrow({ where: { id: userId } })).displayName).toBe("New Name");
  });

  it("does nothing when the name is the same", async () => {
    expect(await changeDisplayName(userId, "New Name")).toEqual({ changed: false, certificatesReissued: 0 });
  });

  it("reports a missing person", async () => {
    expect(await changeDisplayName("00000000-0000-4000-8000-000000000000", "X")).toBeNull();
  });
});