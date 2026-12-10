import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";

const PREFIX = "E2E enrolment";
const emails = {
  instructor: "e2e-instructor@example.test",
  admin: "e2e-admin@example.test",
  learner: "e2e-learner@example.test",
  newcomer: "e2e-newcomer@example.test",
};
type Who = keyof typeof emails;
const FOREIGN_EMAIL = "e2e-enrol-foreign@example.test";
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

describe.skipIf(!process.env.AUTHZ_MATRIX)("enrolment (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  let courseId = "", foreignId = "";

  async function call(who: Who | null, method: "GET" | "POST", path: string, body?: unknown) {
    const headers: Record<string, string> = {};
    if (method !== "GET") headers.origin = env.WEB_ORIGIN; // the site-wide origin check applies to everyone
    if (who) {
      const token = sessions[who];
      headers.cookie = `sid=${token}`;
      if (method !== "GET") headers["x-csrf-token"] = csrfTokenFor(token);
    }
    return app.inject({ method, url: `/api${path}`, headers, ...(body !== undefined ? { payload: body as object } : {}) });
  }
  const bulk = (who: Who | null, userIds: unknown) =>
    call(who, "POST", `/courses/${courseId}/enrollments/bulk`, { userIds });

  async function wipe() {
    const old = await db.course.findMany({ where: { title: { startsWith: PREFIX } }, select: { id: true } });
    const courseIds = old.map((c) => c.id);
    if (courseIds.length > 0) {
      await db.certificate.deleteMany({ where: { courseId: { in: courseIds } } });
      await db.course.deleteMany({ where: { id: { in: courseIds } } });
    }
    await db.user.deleteMany({ where: { email: FOREIGN_EMAIL } });
    await db.organization.deleteMany({ where: { name: `${PREFIX} foreign org` } });
  }

  beforeAll(async () => {
    await app.ready();
    await wipe();
    for (const who of Object.keys(emails) as Who[]) {
      const u = await db.user.findUnique({ where: { email: emails[who] } });
      if (!u) throw new Error(`${emails[who]} is missing. Run: npm run seed:e2e`);
      ids[who] = u.id;
      sessions[who] = await createSession(u.id);
    }
    const org = (await db.user.findUnique({ where: { id: ids.admin } }))!.organizationId!;
    courseId = (
      await db.course.create({
        data: {
          organizationId: org, title: `${PREFIX} course`, learningOutcome: "Outcome",
          createdBy: ids.instructor, state: "published", publishedAt: new Date(),
        },
      })
    ).id;
    const foreignOrg = await db.organization.create({ data: { name: `${PREFIX} foreign org` } });
    foreignId = (
      await db.user.create({
        data: { organizationId: foreignOrg.id, displayName: "Foreign member", email: FOREIGN_EMAIL },
      })
    ).id;
  });

  afterAll(async () => {
    await wipe();
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
  });

  it("enrols several people at once and counts each outcome without revealing anyone else", async () => {
    // two members (one listed twice), one person from another organisation,
    // one person with no organisation, and one unknown id
    const first = await bulk("admin", [ids.learner, ids.instructor, ids.learner, foreignId, ids.newcomer, randomUUID()]);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ enrolled: 2, reactivated: 0, alreadyEnrolled: 0, notMembers: 3 });
    expect(first.body).not.toContain("Foreign");
    expect(await db.enrollment.count({ where: { courseId } })).toBe(2);
    expect(await db.enrollment.count({ where: { courseId, userId: foreignId } })).toBe(0);
    expect(await db.enrollment.count({ where: { courseId, userId: ids.newcomer } })).toBe(0);

    const again = await bulk("admin", [ids.learner, ids.instructor]);
    expect(again.json()).toEqual({ enrolled: 0, reactivated: 0, alreadyEnrolled: 2, notMembers: 0 });
    expect(await db.enrollment.count({ where: { courseId } })).toBe(2);
  });

  it("is only for admins of this organisation", async () => {
    for (const who of ["learner", "instructor"] as const) {
      expect((await bulk(who, [ids.learner])).statusCode).toBe(403);
      expect((await call(who, "POST", `/courses/${courseId}/enrollments/${ids.learner}/withdraw`, {})).statusCode).toBe(403);
    }
    expect((await bulk(null, [ids.learner])).statusCode).toBe(401);
    expect((await call(null, "POST", `/courses/${courseId}/enrollments/${ids.learner}/withdraw`, {})).statusCode).toBe(401);
  });

  it("withdraws without deleting, and enrolling again restores the same enrolment", async () => {
    const before = await db.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId: ids.learner, courseId } } });
    expect((await call("learner", "GET", `/me/courses/${courseId}`)).statusCode).toBe(200);

    expect((await call("admin", "POST", `/courses/${courseId}/enrollments/${ids.learner}/withdraw`, {})).json()).toEqual({ withdrawn: true });
    expect((await call("learner", "GET", `/me/courses/${courseId}`)).statusCode).toBe(404);
    expect((await call("instructor", "GET", `/me/courses/${courseId}`)).statusCode).toBe(200); // others unaffected
    expect((await call("admin", "POST", `/courses/${courseId}/enrollments/${ids.learner}/withdraw`, {})).statusCode).toBe(404);
    expect((await db.enrollment.findUniqueOrThrow({ where: { id: before.id } })).status).toBe("withdrawn");

    const back = await bulk("admin", [ids.learner]);
    expect(back.json()).toEqual({ enrolled: 0, reactivated: 1, alreadyEnrolled: 0, notMembers: 0 });
    const after = await db.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId: ids.learner, courseId } } });
    expect(after).toMatchObject({ id: before.id, status: "active" });
    expect((await call("learner", "GET", `/me/courses/${courseId}`)).statusCode).toBe(200);
  });

  it("the single-person route follows the same rules, including re-activation", async () => {
    await call("admin", "POST", `/courses/${courseId}/enrollments/${ids.learner}/withdraw`, {});
    const one = await call("admin", "POST", `/courses/${courseId}/enrollments`, { userId: ids.learner });
    expect(one.statusCode).toBe(200);
    expect(one.json().enrollment.status).toBe("active");
    const foreign = await call("admin", "POST", `/courses/${courseId}/enrollments`, { userId: foreignId });
    expect(foreign.statusCode).toBe(404);
  });

  it("refuses odd input", async () => {
    expect((await bulk("admin", [])).statusCode).toBe(400);
    expect((await bulk("admin", ["not-an-id"])).statusCode).toBe(400);
    expect((await bulk("admin", Array.from({ length: 201 }, () => randomUUID()))).statusCode).toBe(400);
    expect((await call("admin", "POST", `/courses/${randomUUID()}/enrollments/bulk`, { userIds: [ids.learner] })).statusCode).toBe(404);
    expect((await call("admin", "POST", `/courses/${courseId}/enrollments/not-an-id/withdraw`, {})).statusCode).toBe(404);
  });

  it("refuses new enrolments in an archived course", async () => {
    await db.course.update({ where: { id: courseId }, data: { state: "archived" } });
    const r = await bulk("admin", [ids.admin]);
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe("course_archived");
    expect((await call("admin", "POST", `/courses/${courseId}/enrollments`, { userId: ids.admin })).statusCode).toBe(409);
    expect(await db.enrollment.count({ where: { courseId, userId: ids.admin } })).toBe(0);
  });
});