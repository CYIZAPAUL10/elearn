import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";
import { db } from "../src/lib/db";
import { createSession, validateSession } from "../src/modules/auth/session.service";
import { changeRoles, changeStatus, type Actor } from "../src/modules/orgs/member-admin.service";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const RUN = process.env.AUTHZ_MATRIX === "1";
const AGENT = "members-test";

type Saved = { id: string; roles: Role[] };

describe.skipIf(!RUN)("member management", () => {
  let admin: Actor;
  let instructor: Actor;
  let learnerId: string;
  let outsiderId: string;
  let saved: Saved;

  const byEmail = (email: string) =>
    db.user.findFirstOrThrow({ where: { email }, include: { roles: true } });

  beforeAll(async () => {
    const a = await byEmail("e2e-admin@example.test");
    const i = await byEmail("e2e-instructor@example.test");
    const l = await byEmail("e2e-learner@example.test");
    const o = await byEmail("e2e-newcomer@example.test");
    admin = { id: a.id, organizationId: a.organizationId! };
    instructor = { id: i.id, organizationId: i.organizationId! };
    learnerId = l.id;
    outsiderId = o.id;
    saved = { id: l.id, roles: l.roles.map((r) => r.role) };
  });

  afterAll(async () => {
    if (!saved) return;
    await db.userRole.deleteMany({ where: { userId: saved.id } });
    await db.userRole.createMany({ data: saved.roles.map((role) => ({ userId: saved.id, role })) });
    await db.user.update({ where: { id: saved.id }, data: { status: "active" } });
    await db.session.deleteMany({ where: { userAgent: AGENT } });
  });

  it("will not let an admin change or disable their own account", async () => {
    expect(await changeRoles(admin, admin.id, ["admin", "learner"])).toMatchObject({ ok: false, reason: "self" });
    expect(await changeStatus(admin, admin.id, "disabled")).toMatchObject({ ok: false, reason: "self" });
  });

  it("does not find a person who is not in the organisation", async () => {
    expect(await changeRoles(admin, outsiderId, ["learner"])).toMatchObject({ ok: false, reason: "not_found" });
    expect(await changeStatus(admin, outsiderId, "disabled")).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("refuses an actor who is not an admin", async () => {
    expect(await changeRoles(instructor, learnerId, ["learner", "admin"])).toMatchObject({ ok: false, reason: "forbidden" });
    expect(await changeStatus(instructor, learnerId, "disabled")).toMatchObject({ ok: false, reason: "forbidden" });
  });

  it("changes roles and ends the person's sessions", async () => {
    const token = await createSession(learnerId, AGENT);
    expect(await validateSession(token)).not.toBeNull();

    const r = await changeRoles(admin, learnerId, ["learner", "instructor"]);
    expect(r).toMatchObject({ ok: true, changed: true, after: ["instructor", "learner"] });
    const roles = (await db.userRole.findMany({ where: { userId: learnerId } })).map((x) => x.role).sort();
    expect(roles).toEqual(["instructor", "learner"]);
    expect(await validateSession(token)).toBeNull();
  });

  it("does nothing, and keeps the session, when the roles are the same", async () => {
    const token = await createSession(learnerId, AGENT);
    const r = await changeRoles(admin, learnerId, ["instructor", "learner"]);
    expect(r).toMatchObject({ ok: true, changed: false });
    expect(await validateSession(token)).not.toBeNull();
  });

  it("disables a person: sessions end, nothing is deleted, and re-enabling does not revive old sessions", async () => {
    const before = await createSession(learnerId, AGENT);
    expect(await validateSession(before)).not.toBeNull();

    expect(await changeStatus(admin, learnerId, "disabled")).toMatchObject({ ok: true, changed: true });
    expect((await db.user.findUniqueOrThrow({ where: { id: learnerId } })).status).toBe("disabled");
    expect(await validateSession(before)).toBeNull();
    expect(await validateSession(await createSession(learnerId, AGENT))).toBeNull();

    expect(await changeStatus(admin, learnerId, "disabled")).toMatchObject({ ok: true, changed: false });

    expect(await changeStatus(admin, learnerId, "active")).toMatchObject({ ok: true, changed: true });
    expect(await validateSession(before)).toBeNull();
    expect(await validateSession(await createSession(learnerId, AGENT))).not.toBeNull();
  });
});