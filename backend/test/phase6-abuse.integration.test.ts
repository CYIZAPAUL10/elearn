import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/modules/auth/password";
import { createSession, revokeSession } from "../src/modules/auth/session.service";

const PREFIX = "E2E phase6 abuse";
const PASSWORD = "Correct-Horse-Battery-9";
const PHRASE = "delete my account";
const seeded = {
  instructor: "e2e-instructor@example.test",
  admin: "e2e-admin@example.test",
  learner: "e2e-learner@example.test",
};
const extra = {
  foreignAdmin: { id: "6a6a6a6a-0000-4000-8000-0000000000a1", email: "p6-foreign-admin@example.test" },
  plain: { id: "6a6a6a6a-0000-4000-8000-0000000000a2", email: "p6-plain@example.test" },
  inject: { id: "6a6a6a6a-0000-4000-8000-0000000000a3", email: "p6-inject@example.test" },
  victim: { id: "6a6a6a6a-0000-4000-8000-0000000000a4", email: "p6-victim@example.test" },
};
const INJECTED_NAME = "=cmd|' /C calc'!A0";
type Who = keyof typeof seeded | "foreignAdmin" | "plain" | "victim";
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

describe.skipIf(!process.env.AUTHZ_MATRIX)("phase 6 abuse: people, reports, exports, deletion (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  let ownCourse = "";
  let otherCourse = "";

  async function call(who: Who | null, method: "GET" | "POST", path: string, body?: unknown) {
    const headers: Record<string, string> = {};
    if (method !== "GET") headers.origin = env.WEB_ORIGIN;
    if (who) {
      const token = sessions[who];
      headers.cookie = `sid=${token}`;
      if (method !== "GET") headers["x-csrf-token"] = csrfTokenFor(token);
    }
    return app.inject({ method, url: `/api${path}`, headers, ...(body !== undefined ? { payload: body as object } : {}) });
  }
  const rolesOf = async (id: string) =>
    (await db.userRole.findMany({ where: { userId: id } })).map((r) => r.role).sort();
  const statusOf = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id } })).status;

  async function wipe() {
    const old = await db.course.findMany({ where: { title: { startsWith: PREFIX } }, select: { id: true } });
    const courseIds = old.map((c) => c.id);
    if (courseIds.length > 0) {
      await db.certificate.deleteMany({ where: { courseId: { in: courseIds } } });
      await db.course.deleteMany({ where: { id: { in: courseIds } } });
    }
    const userIds = Object.values(extra).map((u) => u.id);
    await db.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.organization.deleteMany({ where: { name: `${PREFIX} foreign org` } });
  }

  beforeAll(async () => {
    await app.ready();
    await wipe();
    for (const who of Object.keys(seeded) as (keyof typeof seeded)[]) {
      const u = await db.user.findUnique({ where: { email: seeded[who] } });
      if (!u) throw new Error(`${seeded[who]} is missing. Run: npm run seed:e2e`);
      ids[who] = u.id;
      sessions[who] = await createSession(u.id);
    }
    const orgId = (await db.user.findUnique({ where: { id: ids.admin } }))!.organizationId!;
    const foreignOrg = await db.organization.create({ data: { name: `${PREFIX} foreign org` } });
    const passwordHash = await hashPassword(PASSWORD);

    const make = (key: keyof typeof extra, name: string, organizationId: string, role: "admin" | "learner", withPassword: boolean) =>
      db.user.create({
        data: {
          id: extra[key].id,
          displayName: name,
          email: extra[key].email,
          organizationId,
          passwordHash: withPassword ? passwordHash : null,
          roles: { create: [{ role }] },
        },
      });
    await make("foreignAdmin", "Foreign admin", foreignOrg.id, "admin", false);
    await make("plain", "Plain learner", orgId, "learner", true);
    await make("inject", INJECTED_NAME, orgId, "learner", false);
    await make("victim", "P6 victim", orgId, "learner", true);
    for (const who of ["foreignAdmin", "plain", "victim"] as const) {
      ids[who] = extra[who].id;
      sessions[who] = await createSession(extra[who].id);
    }

    const course = (title: string, createdBy: string) =>
      db.course.create({
        data: {
          organizationId: orgId, title: `${PREFIX} ${title}`, learningOutcome: "Outcome",
          createdBy, state: "published", publishedAt: new Date(),
        },
      });
    ownCourse = (await course("instructor course", ids.instructor)).id;
    otherCourse = (await course("admin course", ids.admin)).id;
    await db.enrollment.create({ data: { userId: ids.learner, courseId: ownCourse, enrolledBy: ids.admin } });
    await db.enrollment.create({ data: { userId: extra.inject.id, courseId: ownCourse, enrolledBy: ids.admin } });
  });

  afterAll(async () => {
    await wipe();
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
  });

  it("an admin of another organisation cannot read or change anything here", async () => {
    const before = {
      enrolments: await db.enrollment.count({ where: { courseId: ownCourse } }),
      roles: await rolesOf(ids.learner),
      status: await statusOf(ids.learner),
    };
    const refused = [
      await call("foreignAdmin", "GET", `/courses/${ownCourse}/report`),
      await call("foreignAdmin", "GET", `/courses/${ownCourse}/report.csv`),
      await call("foreignAdmin", "POST", `/courses/${ownCourse}/enrollments/bulk`, { userIds: [ids.learner] }),
      await call("foreignAdmin", "POST", `/courses/${ownCourse}/enrollments/${ids.learner}/withdraw`, {}),
      await call("foreignAdmin", "POST", `/orgs/current/members/${ids.learner}/roles`, { roles: ["admin"] }),
      await call("foreignAdmin", "POST", `/orgs/current/members/${ids.learner}/disable`, {}),
      await call("foreignAdmin", "POST", `/orgs/current/members/${ids.learner}/enable`, {}),
      await call("foreignAdmin", "POST", `/orgs/current/members/${ids.learner}/reset-code`, {}),
    ];
    for (const r of refused) expect(r.statusCode).toBe(404);

    const members = await call("foreignAdmin", "GET", "/orgs/current/members");
    expect(members.statusCode).toBe(200);
    expect(members.body).not.toContain("e2e-");
    expect(members.body).not.toContain(ids.learner);
    const reports = await call("foreignAdmin", "GET", "/orgs/current/reports/courses");
    expect(reports.statusCode).toBe(200);
    expect(reports.body).not.toContain(PREFIX);

    expect(await db.enrollment.count({ where: { courseId: ownCourse } })).toBe(before.enrolments);
    expect(await rolesOf(ids.learner)).toEqual(before.roles);
    expect(await statusOf(ids.learner)).toBe(before.status);
  });

  it("an instructor sees only their own course and cannot manage people or delete themselves", async () => {
    expect((await call("instructor", "GET", `/courses/${ownCourse}/report`)).statusCode).toBe(200);
    expect((await call("instructor", "GET", `/courses/${otherCourse}/report`)).statusCode).toBe(404);
    expect((await call("instructor", "GET", `/courses/${ownCourse}/report.csv`)).statusCode).toBe(403);

    const roles = await rolesOf(ids.learner);
    expect((await call("instructor", "POST", `/orgs/current/members/${ids.learner}/roles`, { roles: ["admin"] })).statusCode).toBe(403);
    expect((await call("instructor", "POST", `/orgs/current/members/${ids.learner}/disable`, {})).statusCode).toBe(403);
    expect(await rolesOf(ids.learner)).toEqual(roles);
    expect(await statusOf(ids.learner)).toBe("active");

    const del = await call("instructor", "POST", "/me/delete-account", { confirm: PHRASE });
    expect(del.statusCode).toBe(403);
    expect(await statusOf(ids.instructor)).toBe("active");
  });

  it("a learner is refused on every staff and admin route", async () => {
    const refused = [
      await call("learner", "GET", `/courses/${ownCourse}/report`),
      await call("learner", "GET", `/courses/${ownCourse}/report.csv`),
      await call("learner", "GET", "/orgs/current/reports/courses"),
      await call("learner", "GET", "/orgs/current/members"),
      await call("learner", "GET", "/orgs/current/at-summary"),
      await call("learner", "POST", `/orgs/current/members/${ids.learner}/roles`, { roles: ["admin"] }),
      await call("learner", "POST", `/orgs/current/members/${ids.learner}/disable`, {}),
    ];
    for (const r of refused) expect(r.statusCode).toBe(403);
    expect(await rolesOf(ids.learner)).not.toContain("admin");
  });

  it("refuses to escalate: own roles, disabling yourself, made-up roles, empty roles", async () => {
    const adminRoles = await rolesOf(ids.admin);
    expect((await call("admin", "POST", `/orgs/current/members/${ids.admin}/roles`, { roles: ["learner"] })).statusCode).toBe(403);
    expect((await call("admin", "POST", `/orgs/current/members/${ids.admin}/disable`, {})).statusCode).toBe(403);
    expect(await rolesOf(ids.admin)).toEqual(adminRoles);
    expect(await statusOf(ids.admin)).toBe("active");

    expect((await call("admin", "POST", `/orgs/current/members/${ids.plain}/roles`, { roles: ["superadmin"] })).statusCode).toBe(400);
    expect((await call("admin", "POST", `/orgs/current/members/${ids.plain}/roles`, { roles: [] })).statusCode).toBe(400);
    expect(await rolesOf(ids.plain)).toEqual(["learner"]);

    expect((await call("plain", "POST", `/orgs/current/members/${ids.plain}/roles`, { roles: ["admin"] })).statusCode).toBe(403);
    expect(await rolesOf(ids.plain)).toEqual(["learner"]);
  });

  it("changes only the name when extra fields are sent to the name route", async () => {
    const res = await call("plain", "POST", "/me/display-name", {
      displayName: "Changed Name",
      roles: ["admin"],
      status: "disabled",
      email: "someone-else@example.test",
      organizationId: "6a6a6a6a-0000-4000-8000-000000000000",
    });
    expect(res.statusCode).toBe(200);
    const u = await db.user.findUniqueOrThrow({ where: { id: ids.plain } });
    expect(u.displayName).toBe("Changed Name");
    expect(u.status).toBe("active");
    expect(u.email).toBe(extra.plain.email);
    expect(u.organizationId).not.toBe("6a6a6a6a-0000-4000-8000-000000000000");
    expect(await rolesOf(ids.plain)).toEqual(["learner"]);
  });

  it("a data download holds only the owner's data and never a password hash", async () => {
    const res = await call("plain", "GET", "/me/data-export");
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-disposition"]).toContain("attachment");
    expect(res.body).toContain(extra.plain.email);
    expect(res.body).not.toContain("e2e-");
    expect(res.body).not.toContain(ids.learner);
    expect(res.body).not.toContain("argon2");
    expect((res.json() as { account: { id: string } }).account.id).toBe(ids.plain);
  });

  it("a spreadsheet formula in a name cannot run from the CSV, and the export is audited", async () => {
    const before = await db.auditLog.count({ where: { action: "report.exported", entityId: ownCourse } });
    const res = await call("admin", "GET", `/courses/${ownCourse}/report.csv`);
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toContain("attachment");
    const lines = res.body.replace("\uFEFF", "").split(/\r?\n/).filter(Boolean);
    expect(lines.some((l) => l.startsWith("'=cmd|"))).toBe(true);
    expect(lines.some((l) => /^[=+\-@]/.test(l))).toBe(false);
    expect(res.body).not.toContain(",=cmd");
    expect(await db.auditLog.count({ where: { action: "report.exported", entityId: ownCourse } })).toBe(before + 1);
  });

  it("refuses every wrong way to delete an account", async () => {
    const intact = async () => {
      const u = await db.user.findUniqueOrThrow({ where: { id: ids.victim } });
      return u.status === "active" && u.email === extra.victim.email;
    };
    const noOrigin = await app.inject({
      method: "POST",
      url: "/api/me/delete-account",
      headers: { cookie: `sid=${sessions.victim}`, "x-csrf-token": csrfTokenFor(sessions.victim) },
      payload: { confirm: PHRASE, password: PASSWORD },
    });
    expect(noOrigin.statusCode).toBe(403);

    expect((await call("victim", "POST", "/me/delete-account", { confirm: "yes", password: PASSWORD })).statusCode).toBe(400);
    const wrong = await call("victim", "POST", "/me/delete-account", { confirm: PHRASE, password: "not-the-password" });
    expect(wrong.statusCode).toBe(403);
    expect((wrong.json() as { error: string }).error).toBe("wrong_password");
    expect((await call("victim", "POST", "/me/delete-account", { confirm: PHRASE })).statusCode).toBe(403);
    expect((await call("admin", "POST", "/me/delete-account", { confirm: PHRASE, password: "x" })).statusCode).toBe(403);
    expect(await intact()).toBe(true);
    expect(await statusOf(ids.admin)).toBe("active");
  });

  it("deleting your own account ends the session at once and leaves an empty shell", async () => {
    const res = await call("victim", "POST", "/me/delete-account", { confirm: PHRASE, password: PASSWORD });
    expect(res.statusCode).toBe(200);
    const u = await db.user.findUniqueOrThrow({ where: { id: ids.victim } });
    expect(u).toMatchObject({ email: null, username: null, passwordHash: null, status: "deleted" });
    expect((await call("victim", "GET", "/me/data-export")).statusCode).toBe(401);
    expect((await call("victim", "POST", "/me/delete-account", { confirm: PHRASE, password: PASSWORD })).statusCode).toBe(401);
  });
});