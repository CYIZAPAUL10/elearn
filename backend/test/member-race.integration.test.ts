import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "../src/lib/db";
import { changeRoles, changeStatus } from "../src/modules/orgs/member-admin.service";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const RUN = process.env.AUTHZ_MATRIX === "1";
const stamp = Date.now();

describe.skipIf(!RUN)("two admins acting at the same moment", () => {
  let orgId = "";
  const created: string[] = [];

  const makeAdmin = async (tag: string) => {
    const u = await db.user.create({
      data: {
        displayName: `Race ${tag}`,
        email: `race-${tag}-${stamp}@example.test`,
        organizationId: orgId,
        roles: { create: [{ role: "admin" }] },
      },
    });
    created.push(u.id);
    return u.id;
  };

  beforeAll(async () => {
    const seeded = await db.user.findFirstOrThrow({ where: { email: "e2e-admin@example.test" } });
    orgId = seeded.organizationId!;
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: created } } });
  });

  it("lets only one of two admins demote the other", async () => {
    const a = await makeAdmin("a1");
    const b = await makeAdmin("b1");
    const [r1, r2] = await Promise.all([
      changeRoles({ id: a, organizationId: orgId }, b, ["learner"]),
      changeRoles({ id: b, organizationId: orgId }, a, ["learner"]),
    ]);
    const outcomes = [r1, r2].map((r) => (r.ok ? "ok" : r.reason)).sort();
    expect(outcomes).toEqual(["forbidden", "ok"]);
    const stillAdmin = await db.userRole.count({ where: { userId: { in: [a, b] }, role: "admin" } });
    expect(stillAdmin).toBe(1);
  });

  it("lets only one of two admins disable the other", async () => {
    const a = await makeAdmin("a2");
    const b = await makeAdmin("b2");
    const [r1, r2] = await Promise.all([
      changeStatus({ id: a, organizationId: orgId }, b, "disabled"),
      changeStatus({ id: b, organizationId: orgId }, a, "disabled"),
    ]);
    const outcomes = [r1, r2].map((r) => (r.ok ? "ok" : r.reason)).sort();
    expect(outcomes).toEqual(["forbidden", "ok"]);
    const active = await db.user.count({ where: { id: { in: [a, b] }, status: "active" } });
    expect(active).toBe(1);
  });
});