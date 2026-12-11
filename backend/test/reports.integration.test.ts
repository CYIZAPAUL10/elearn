import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";
import { issueCertificate } from "../src/modules/certificates/issue";

const PREFIX = "E2E report";
const emails = {
  instructor: "e2e-instructor@example.test",
  admin: "e2e-admin@example.test",
  learner: "e2e-learner@example.test",
  newcomer: "e2e-newcomer@example.test",
};
type Who = keyof typeof emails;
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

describe.skipIf(!process.env.AUTHZ_MATRIX)("reports (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  let courseId = "", lessonA = "", lessonB = "", quizId = "", learnerEnrollment = "", adminEnrollment = "";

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

  async function wipe() {
    const old = await db.course.findMany({ where: { title: { startsWith: PREFIX } }, select: { id: true } });
    const courseIds = old.map((c) => c.id);
    if (courseIds.length === 0) return;
    await db.certificate.deleteMany({ where: { courseId: { in: courseIds } } });
    await db.course.deleteMany({ where: { id: { in: courseIds } } });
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
    const mod = await db.module.create({ data: { courseId, title: "Module", position: 1024 } });
    const lesson = (title: string, position: number) =>
      db.lesson.create({
        data: {
          moduleId: mod.id, title, position, required: true,
          body: doc(title), publishedBody: doc(title), publishedVersion: 1, publishedAt: new Date(),
        },
      });
    lessonA = (await lesson("Lesson A", 1024)).id;
    lessonB = (await lesson("Lesson B", 2048)).id;
    quizId = (
      await db.quiz.create({
        data: {
          moduleId: mod.id, title: "Quiz", passMark: 60, publishedAt: new Date(),
          questions: { create: [{ position: 1024, type: "truefalse", prompt: "True?", points: 1, explanation: "", config: { answer: true } }] },
        },
      })
    ).id;
    learnerEnrollment = (await db.enrollment.create({ data: { userId: ids.learner, courseId, enrolledBy: ids.admin } })).id;
    await db.enrollment.create({ data: { userId: ids.instructor, courseId, enrolledBy: ids.admin } });
    adminEnrollment = (await db.enrollment.create({ data: { userId: ids.admin, courseId, enrolledBy: ids.admin } })).id;

    // the learner finishes everything; the instructor only opens a lesson; the admin does nothing
    for (const l of [lessonA, lessonB]) await call("learner", "POST", `/me/courses/${courseId}/lessons/${l}/complete`, {});
    await db.quizAttempt.create({
      data: { quizId, userId: ids.learner, number: 1, status: "submitted", submittedAt: new Date(), scorePct: 100, passed: true },
    });
    await call("instructor", "GET", `/me/courses/${courseId}/lessons/${lessonA}`);
  });

  afterAll(async () => {
    await wipe();
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
  });

  const report = (who: Who | null) => call(who, "GET", `/courses/${courseId}/report`);

  it("counts who has not started, who is in progress and who has completed", async () => {
    const res = await report("admin");
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.summary).toEqual({ enrolled: 3, notStarted: 1, inProgress: 1, completed: 1 });
    const byName = Object.fromEntries(body.learners.map((l: { userId: string }) => [l.userId, l]));
    expect(byName[ids.learner]).toMatchObject({ state: "completed", percent: 100, completedAt: null });
    expect(byName[ids.instructor]).toMatchObject({ state: "in_progress" });
    expect(byName[ids.admin]).toMatchObject({ state: "not_started", percent: 0 });
  });

  it("shows the completion date once the certificate exists", async () => {
    expect(await issueCertificate(learnerEnrollment)).toBe("issued");
    const cert = await db.certificate.findFirstOrThrow({ where: { enrollmentId: learnerEnrollment, supersededAt: null } });
    const row = (await report("admin")).json().learners.find((l: { userId: string }) => l.userId === ids.learner);
    expect(new Date(row.completedAt).getTime()).toBe(cert.issuedAt.getTime());
  });

  it("is for admins and the course's own instructor only, and shows only what a report needs", async () => {
    expect((await report("instructor")).statusCode).toBe(200); // created the course
    expect((await report("learner")).statusCode).toBe(403);
    expect((await report("newcomer")).statusCode).toBe(403);
    expect((await report(null)).statusCode).toBe(401);

    const body = (await report("admin")).body;
    expect(body).not.toMatch(/passwordHash|password_hash|roles|token/i);
    const row = (await report("admin")).json().learners[0];
    expect(Object.keys(row).sort()).toEqual(
      ["completedAt", "completedLessons", "enrolledAt", "name", "passedQuizzes", "percent", "requiredLessons", "requiredQuizzes", "signIn", "state", "userId"].sort(),
    );
  });

  it("leaves withdrawn people out", async () => {
    expect((await call("admin", "POST", `/courses/${courseId}/enrollments/${ids.admin}/withdraw`, {})).statusCode).toBe(200);
    expect((await report("admin")).json().summary).toEqual({ enrolled: 2, notStarted: 0, inProgress: 1, completed: 1 });
    expect(adminEnrollment).toBeTruthy();
  });

  it("gives admins an organisation summary, and nobody else", async () => {
    const res = await call("admin", "GET", "/orgs/current/reports/courses");
    expect(res.statusCode).toBe(200);
    const mine = res.json().courses.find((c: { id: string }) => c.id === courseId);
    expect(mine).toMatchObject({ title: `${PREFIX} course`, enrolled: 2, notStarted: 0, inProgress: 1, completed: 1 });
    expect((await call("instructor", "GET", "/orgs/current/reports/courses")).statusCode).toBe(403);
    expect((await call("learner", "GET", "/orgs/current/reports/courses")).statusCode).toBe(403);
    expect((await call(null, "GET", "/orgs/current/reports/courses")).statusCode).toBe(401);
  });
});