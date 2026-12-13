import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "../src/lib/db";
import { changeDisplayName } from "../src/modules/account/account.service";
import { buildExport } from "../src/modules/account/export.service";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const RUN = process.env.AUTHZ_MATRIX === "1";

describe.skipIf(!RUN)("account", () => {
  let userId = "";

  beforeAll(async () => {
    const u = await db.user.create({
      data: {
        displayName: "Throwaway Person",
        email: `throwaway-${Date.now()}@example.test`,
        passwordHash: "$argon2id$secret-hash-that-must-never-be-exported",
      },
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

  it("exports the person's data and never the password hash", async () => {
    const data = await buildExport(userId, null);
    expect(data).not.toBeNull();
    expect(data!.account.displayName).toBe("New Name");
    expect(data!.account.signInMethods).toEqual(["password"]);
    expect(data!.enrolments).toEqual([]);
    expect(data!.assistiveTechnology).toBeNull();
    const text = JSON.stringify(data);
    expect(text).not.toContain("argon2");
    expect(text).not.toContain("passwordHash");
  });

  it("reports a missing person for an export", async () => {
    expect(await buildExport("00000000-0000-4000-8000-000000000000", null)).toBeNull();
  });
});