import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";
import { loadCompletion } from "../src/modules/certificates/completion";
import { issueCertificate, reissueForNameChange, issueMissingCertificates } from "../src/modules/certificates/issue";

const PREFIX = "E2E certificates";
const emails = {
  instructor: "e2e-instructor@example.test",
  admin: "e2e-admin@example.test",
  learner: "e2e-learner@example.test",
  newcomer: "e2e-newcomer@example.test",
};
type Who = keyof typeof emails;
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
async function wipeTestCourses() {
  const old = await db.course.findMany({ where: { title: { startsWith: PREFIX } }, select: { id: true } });
  const courseIds = old.map((c) => c.id);
  if (courseIds.length === 0) return;
  await db.certificate.deleteMany({ where: { courseId: { in: courseIds } } });
  await db.course.deleteMany({ where: { id: { in: courseIds } } });
}
describe.skipIf(!process.env.AUTHZ_MATRIX)("completion and certificates (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  let courseId = "", lessonId = "", quizId = "", enrollmentId = "", originalName = "";

  async function call(who: Who | null, method: "GET" | "POST", path: string, body?: unknown) {
    const headers: Record<string, string> = {};
    if (who) {
      const token = sessions[who];
      headers.cookie = `sid=${token}`;
      if (method !== "GET") {
        headers.origin = env.WEB_ORIGIN;
        headers["x-csrf-token"] = csrfTokenFor(token);
      }
    }
    return app.inject({ method, url: `/api${path}`, headers, ...(body !== undefined ? { payload: body as object } : {}) });
  }

  beforeAll(async () => {
    await app.ready();
    await wipeTestCourses();
    for (const who of Object.keys(emails) as Who[]) {
      const u = await db.user.findUnique({ where: { email: emails[who] } });
      if (!u) throw new Error(`${emails[who]} is missing. Run: npm run seed:e2e`);
      ids[who] = u.id;
      sessions[who] = await createSession(u.id);
    }
    originalName = (await db.user.findUniqueOrThrow({ where: { id: ids.learner } })).displayName;
    const org = (await db.user.findUnique({ where: { id: ids.admin } }))!.organizationId!;
    const course = await db.course.create({
      data: {
        organizationId: org, title: `${PREFIX} course`, learningOutcome: "Outcome",
        createdBy: ids.instructor, state: "published", publishedAt: new Date(),
      },
    });
    courseId = course.id;
    const mod = await db.module.create({ data: { courseId, title: "Module", position: 1024 } });
    const lesson = await db.lesson.create({
      data: {
        moduleId: mod.id, title: "Lesson", position: 1024, required: true,
        body: doc("Text"), publishedBody: doc("Text"), publishedVersion: 1, publishedAt: new Date(),
      },
    });
    lessonId = lesson.id;
    const quiz = await db.quiz.create({
      data: {
        moduleId: mod.id, title: "Quiz", passMark: 60, publishedAt: new Date(),
        questions: {
          create: [{
            position: 1024, type: "truefalse", prompt: "True?", points: 1, explanation: "",
            config: { answer: true },
          }],
        },
      },
    });
    quizId = quiz.id;
    enrollmentId = (await db.enrollment.create({ data: { userId: ids.learner, courseId, enrolledBy: ids.admin } })).id;
  });

    afterAll(async () => {
    await db.user.update({ where: { id: ids.learner }, data: { displayName: originalName } });
    await wipeTestCourses();
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
  });

  it("is not complete until every required lesson is done and every required quiz is passed", async () => {
    expect((await loadCompletion(ids.learner, courseId)).complete).toBe(false);
    expect(await issueCertificate(enrollmentId)).toBe("not_complete");

    expect((await call("learner", "POST", `/me/courses/${courseId}/lessons/${lessonId}/complete`, {})).statusCode).toBe(200);
    expect(await loadCompletion(ids.learner, courseId)).toMatchObject({
      requiredLessons: 1, completedLessons: 1, requiredQuizzes: 1, passedQuizzes: 0, complete: false,
    });
    expect(await issueCertificate(enrollmentId)).toBe("not_complete");
    expect(await db.certificate.count({ where: { enrollmentId } })).toBe(0);
  });

  it("issues exactly one certificate, even when asked many times at the same moment", async () => {
    await db.quizAttempt.create({
      data: { quizId, userId: ids.learner, number: 1, status: "submitted", submittedAt: new Date(), scorePct: 100, passed: true },
    });
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => issueCertificate(enrollmentId)));
    expect(results.filter((r) => r === "issued")).toHaveLength(1);
    expect(results.every((r) => r === "issued" || r === "exists")).toBe(true);
    expect(await db.certificate.count({ where: { enrollmentId, supersededAt: null } })).toBe(1);
    expect(await issueCertificate(enrollmentId)).toBe("exists");
  });

  it("shows a learner only their own certificates", async () => {
    const list = (await call("learner", "GET", "/me/certificates")).json().certificates;
    const mineHere = list.find((c: { courseId: string }) => c.courseId === courseId);
    expect(mineHere).toMatchObject({ courseTitle: `${PREFIX} course`, verificationEnabled: true, superseded: false });
    expect(mineHere.code).toHaveLength(32);

    expect((await call("learner", "GET", `/me/certificates/${mineHere.id}`)).statusCode).toBe(200);
    expect((await call("newcomer", "GET", `/me/certificates/${mineHere.id}`)).statusCode).toBe(404);
    expect((await call("newcomer", "POST", `/me/certificates/${mineHere.id}/verification`, { enabled: false })).statusCode).toBe(404);
    expect((await call("newcomer", "GET", "/me/certificates")).json().certificates).toEqual([]);
  });

  it("verifies publicly with only the allowed details, and the learner can switch it off", async () => {
    const mineHere = (await call("learner", "GET", "/me/certificates")).json().certificates.find(
      (c: { courseId: string }) => c.courseId === courseId,
    );
    const open = await call(null, "GET", `/verify/${mineHere.code}`);
    expect(open.statusCode).toBe(200);
    expect(Object.keys(open.json()).sort()).toEqual(["course", "date", "name", "organization", "valid"]);
    expect(open.json()).toMatchObject({ valid: true, course: `${PREFIX} course` });
    expect(open.body).not.toContain("@");

    await call("learner", "POST", `/me/certificates/${mineHere.id}/verification`, { enabled: false });
    expect((await call(null, "GET", `/verify/${mineHere.code}`)).statusCode).toBe(404);
    await call("learner", "POST", `/me/certificates/${mineHere.id}/verification`, { enabled: true });
    expect((await call(null, "GET", `/verify/${mineHere.code}`)).statusCode).toBe(200);

    expect((await call(null, "GET", `/verify/${"B".repeat(32)}`)).statusCode).toBe(404);
    expect((await call(null, "GET", "/verify/short")).statusCode).toBe(404);
  });

  it("issues a new certificate when the name changes, and marks the old one as replaced", async () => {
    const before = await db.certificate.findFirstOrThrow({ where: { enrollmentId, supersededAt: null } });
    await db.user.update({ where: { id: ids.learner }, data: { displayName: "Renamed Learner" } });
    expect(await reissueForNameChange(ids.learner)).toBe(1);
    expect(await reissueForNameChange(ids.learner)).toBe(0); // nothing left to replace

    const active = await db.certificate.findMany({ where: { enrollmentId, supersededAt: null } });
    expect(active).toHaveLength(1);
    expect(active[0]).toMatchObject({ recipientName: "Renamed Learner", issuedAt: before.issuedAt });
    expect(active[0]!.code).not.toBe(before.code);

    const old = await call(null, "GET", `/verify/${before.code}`);
    expect(old.json()).toEqual({ valid: false, status: "replaced" });
    const fresh = await call(null, "GET", `/verify/${active[0]!.code}`);
    expect(fresh.json()).toMatchObject({ valid: true, name: "Renamed Learner" });
  });
    it("tells the course page whether the course is complete and which certificate to show", async () => {
    const view = (await call("learner", "GET", `/me/courses/${courseId}`)).json();
    const active = await db.certificate.findFirstOrThrow({ where: { enrollmentId, supersededAt: null } });
    expect(view.completion).toEqual({ complete: true, certificateId: active.id });
    expect((await call("newcomer", "GET", `/me/courses/${courseId}`)).statusCode).toBe(404);
  });
    it("gives the owner an accessible PDF, and nobody else", async () => {
    const active = await db.certificate.findFirstOrThrow({ where: { enrollmentId, supersededAt: null } });
    const mine = await call("learner", "GET", `/me/certificates/${active.id}/pdf`);
    expect(mine.statusCode).toBe(200);
    expect(mine.headers["content-type"]).toContain("application/pdf");
    expect(mine.headers["content-disposition"]).toContain("attachment");
    expect(mine.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");

    expect((await call("newcomer", "GET", `/me/certificates/${active.id}/pdf`)).statusCode).toBe(404);
    expect((await call(null, "GET", `/me/certificates/${active.id}/pdf`)).statusCode).toBe(401);

    const old = await db.certificate.findFirstOrThrow({ where: { enrollmentId, supersededAt: { not: null } } });
    expect((await call("learner", "GET", `/me/certificates/${old.id}/pdf`)).statusCode).toBe(404);
  });
    it("the nightly sweep issues a certificate that was missed, and does nothing the second time", async () => {
    await db.certificate.deleteMany({ where: { enrollmentId } }); // as if the job had been lost
    const first = await issueMissingCertificates({ courseId });
    expect(first.issued).toBe(1);
    expect(await db.certificate.count({ where: { enrollmentId, supersededAt: null } })).toBe(1);
    expect((await issueMissingCertificates({ courseId })).issued).toBe(0);
  });
});