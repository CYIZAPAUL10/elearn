import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "../src/lib/db";
import type { AtKey } from "../src/modules/at/crypto";
import { CONSENT_VERSION, loadSummary, readProfile, saveProfile, withdrawProfile } from "../src/modules/at/at.service";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const RUN = process.env.AUTHZ_MATRIX === "1";
const keys: AtKey[] = [{ id: "t1", bytes: Buffer.alloc(32, 5) }];

describe.skipIf(!RUN)("AT profile storage", () => {
  let learnerId = "";
  let instructorId = "";
  let orgId = "";

  beforeAll(async () => {
    const l = await db.user.findFirstOrThrow({ where: { email: "e2e-learner@example.test" } });
    const i = await db.user.findFirstOrThrow({ where: { email: "e2e-instructor@example.test" } });
    learnerId = l.id;
    instructorId = i.id;
    orgId = l.organizationId!;
    await db.userAtProfile.deleteMany({ where: { userId: { in: [learnerId, instructorId] } } });
  });

  afterAll(async () => {
    await db.userAtProfile.deleteMany({ where: { userId: { in: [learnerId, instructorId] } } });
  });

  it("stores the choices encrypted and reads them back", async () => {
    expect(await saveProfile(learnerId, ["screen_reader", "captions"], keys)).toEqual({ created: true });
    const row = await db.userAtProfile.findUniqueOrThrow({ where: { userId: learnerId } });
    expect(row.selfReport).not.toContain("screen_reader");
    expect(row.consentTextVersion).toBe(CONSENT_VERSION);
    expect(await readProfile(learnerId, keys)).toMatchObject({ selection: ["screen_reader", "captions"] });
  });

  it("updates the same row instead of adding another", async () => {
    expect(await saveProfile(learnerId, ["none"], keys)).toEqual({ created: false });
    expect(await db.userAtProfile.count({ where: { userId: learnerId } })).toBe(1);
    expect(await readProfile(learnerId, keys)).toMatchObject({ selection: ["none"] });
  });

  it("cannot be read from another person's row", async () => {
    const row = await db.userAtProfile.findUniqueOrThrow({ where: { userId: learnerId } });
    await db.userAtProfile.create({
      data: { userId: instructorId, selfReport: row.selfReport, consentAt: new Date(), consentTextVersion: "copy" },
    });
    expect(await readProfile(instructorId, keys)).toBeNull();
  });

  it("cannot be read with the wrong key", async () => {
    expect(await readProfile(learnerId, [{ id: "t1", bytes: Buffer.alloc(32, 6) }])).toBeNull();
  });

  it("hides every total while fewer than 10 people have shared", async () => {
    const s = await loadSummary(orgId, keys);
    expect(s.total).toBeNull();
    expect(s.options.every((o) => o.count === null)).toBe(true);
  });

  it("withdraws by deleting the row", async () => {
    expect(await withdrawProfile(learnerId)).toBe(true);
    expect(await db.userAtProfile.count({ where: { userId: learnerId } })).toBe(0);
    expect(await withdrawProfile(learnerId)).toBe(false);
  });
});