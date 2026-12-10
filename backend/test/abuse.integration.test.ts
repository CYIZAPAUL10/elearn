import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";
import { loadCompletion } from "../src/modules/certificates/completion";
import { issueCertificate, newCode } from "../src/modules/certificates/issue";

const PREFIX = "E2E abuse";
const emails = {
  instructor: "e2e-instructor@example.test",
  admin: "e2e-admin@example.test",
  learner: "e2e-learner@example.test",
  newcomer: "e2e-newcomer@example.test",
};
type Who = keyof typeof emails;
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const rows = [
  {
    position: 1024, type: "single", prompt: "Pick right", points: 1, explanation: "Because A.",
    config: { options: [{ id: "a", text: "Right", correct: true }, { id: "b", text: "Wrong", correct: false }] },
  },
  { position: 2048, type: "truefalse", prompt: "Is it true?", points: 1, explanation: "It is true.", config: { answer: true } },
  { position: 3072, type: "short", prompt: "Capital?", points: 1, explanation: "Kigali.", config: { accepted: ["secretanswer"] } },
];
const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

describe.skipIf(!process.env.AUTHZ_MATRIX)("abuse: quizzes and certificates (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  let courseId = "", modA = "", modB = "", modC = "", lessonId = "", enrollmentId = "", newcomerEnrollmentId = "";
  let closedUrl = "", certCode = "";

  async function call(who: Who | null, method: "GET" | "PUT" | "POST", path: string, body?: unknown) {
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
  const q = (m: string) => `/me/courses/${courseId}/modules/${m}/quiz`;
  async function start(who: Who, m: string) {
    const res = await call(who, "POST", `${q(m)}/attempts`, {});
    return { res, current: res.json().current as { id: string; questions: { id: string }[] } };
  }
  const makeQuiz = (moduleId: string, over: Record<string, unknown> = {}) =>
    db.quiz.create({
      data: { moduleId, title: "Quiz", passMark: 60, publishedAt: new Date(), ...over, questions: { create: rows } },
    });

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
    enrollmentId = (await db.enrollment.create({ data: { userId: ids.learner, courseId, enrolledBy: ids.admin } })).id;
    newcomerEnrollmentId = (await db.enrollment.create({ data: { userId: ids.newcomer, courseId, enrolledBy: ids.admin } })).id;

    const mk = async (title: string, position: number) => (await db.module.create({ data: { courseId, title, position } })).id;
    modA = await mk("A", 1024);
    modB = await mk("B", 2048);
    modC = await mk("C", 3072);
    lessonId = (
      await db.lesson.create({
        data: {
          moduleId: modA, title: "Lesson", position: 1024, required: true,
          body: doc("Text"), publishedBody: doc("Text"), publishedVersion: 1, publishedAt: new Date(),
        },
      })
    ).id;
    await makeQuiz(modA); // the one required quiz
    await makeQuiz(modB, { maxAttempts: 2, required: false });
    await makeQuiz(modC, { timeLimitMinutes: 30, required: false });
  });

  afterAll(async () => {
    await wipe();
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
  });

  it("does not believe what the client says about its own result", async () => {
    const { current } = await start("learner", modA);
    const url = `${q(modA)}/attempts/${current.id}`;
    const done = await call("learner", "POST", `${url}/submit`, {
      passed: true, scorePct: 100, score: 100, status: "submitted", answers: {},
    });
    expect(done.statusCode).toBe(200);
    expect(done.json().result.attempt).toMatchObject({ scorePct: 0, passed: false });
    const row = await db.quizAttempt.findUniqueOrThrow({ where: { id: current.id } });
    expect(row).toMatchObject({ scorePct: 0, passed: false });
  });

  it("gives one result when the same attempt is submitted many times at the same moment", async () => {
    const { current } = await start("learner", modA);
    const [q1, q2, q3] = current.questions.map((x) => x.id);
    const url = `${q(modA)}/attempts/${current.id}`;
    await call("learner", "PUT", `${url}/answers`, { questionId: q1, answer: "a" });
    await call("learner", "PUT", `${url}/answers`, { questionId: q2, answer: true });

    const sends = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        call("learner", "POST", `${url}/submit`, i % 2 ? { answers: { [q3!]: "secretanswer" } } : {}),
      ),
    );
    for (const s of sends) expect(s.statusCode).toBe(200);
    const scores = new Set(sends.map((s) => s.json().result.attempt.scorePct));
    expect(scores.size).toBe(1);

    const row = await db.quizAttempt.findUniqueOrThrow({ where: { id: current.id } });
    expect(row.status).toBe("submitted");
    expect(row.scorePct).toBe([...scores][0]);
    expect(row.passed).toBe(true);
    expect(
      await db.quizAttempt.count({ where: { userId: ids.learner, quiz: { moduleId: modA }, status: "submitted" } }),
    ).toBe(2);
    closedUrl = url;
  });

  it("cannot change, extend or reopen a submitted attempt", async () => {
    const before = await db.quizAttempt.findFirstOrThrow({ where: { id: closedUrl.split("/").pop()! } });
    const first = (await db.quizAttempt.findFirstOrThrow({ where: { id: before.id } })).answers;
    const q1 = (await db.quizQuestion.findFirstOrThrow({ where: { quiz: { moduleId: modA }, position: 1024 } })).id;

    expect((await call("learner", "PUT", `${closedUrl}/answers`, { questionId: q1, answer: "b" })).statusCode).toBe(409);
    expect((await call("learner", "POST", `${closedUrl}/extend`, {})).statusCode).toBe(409);
    const again = await call("learner", "POST", `${closedUrl}/submit`, { answers: { [q1]: "b" } });
    expect(again.json().result.attempt.scorePct).toBe(before.scorePct);

    const after = await db.quizAttempt.findFirstOrThrow({ where: { id: before.id } });
    expect(after.answers).toEqual(first);
    expect(after.submittedAt).toEqual(before.submittedAt);
  });

  it("answers 404 to another learner, an outsider, the wrong quiz and made-up ids", async () => {
    const id = closedUrl.split("/").pop()!;
    const own = `${q(modA)}/attempts/${id}`;
    const fake = "11111111-1111-4111-8111-111111111111";
    const q1 = fake;

    for (const who of ["newcomer", "instructor"] as const) {
      expect((await call(who, "GET", own)).statusCode).toBe(404);
      expect((await call(who, "PUT", `${own}/answers`, { questionId: q1, answer: "a" })).statusCode).toBe(404);
      expect((await call(who, "POST", `${own}/submit`, {})).statusCode).toBe(404);
      expect((await call(who, "POST", `${own}/extend`, {})).statusCode).toBe(404);
    }
    // the same attempt id under another module's quiz
    expect((await call("learner", "GET", `${q(modB)}/attempts/${id}`)).statusCode).toBe(404);
    expect((await call("learner", "POST", `${q(modB)}/attempts/${id}/submit`, {})).statusCode).toBe(404);
    // an attempt that was never started, and ids that are not ids
    expect((await call("learner", "GET", `${q(modA)}/attempts/${fake}`)).statusCode).toBe(404);
    expect((await call("learner", "POST", `${q(modA)}/attempts/${fake}/submit`, {})).statusCode).toBe(404);
    expect((await call("learner", "GET", `${q(modA)}/attempts/not-an-id`)).statusCode).toBe(404);
    // the other enrolled learner starting a quiz does not touch this learner's attempts
    expect((await start("newcomer", modA)).res.statusCode).toBe(201);
    expect(await db.quizAttempt.count({ where: { userId: ids.learner, quiz: { moduleId: modA } } })).toBe(2);
  });

  it("never allows more attempts than the limit, even with many starts at the same moment", async () => {
    const first = await start("learner", modB);
    await call("learner", "POST", `${q(modB)}/attempts/${first.current.id}/submit`, {});

    const batch = await Promise.all(Array.from({ length: 5 }, () => call("learner", "POST", `${q(modB)}/attempts`, {})));
    for (const r of batch) expect([200, 201]).toContain(r.statusCode);
    expect(new Set(batch.map((r) => r.json().current.id)).size).toBe(1);
    expect(await db.quizAttempt.count({ where: { userId: ids.learner, quiz: { moduleId: modB } } })).toBe(2);

    await call("learner", "POST", `${q(modB)}/attempts/${batch[0]!.json().current.id}/submit`, {});
    const blocked = await Promise.all(Array.from({ length: 5 }, () => call("learner", "POST", `${q(modB)}/attempts`, {})));
    for (const r of blocked) {
      expect(r.statusCode).toBe(409);
      expect(r.json().error).toBe("no_attempts_left");
    }
    expect(await db.quizAttempt.count({ where: { userId: ids.learner, quiz: { moduleId: modB } } })).toBe(2);
  });

  it("sets the deadline on the server, and doubles the time only once however many requests arrive", async () => {
    const res = await call("learner", "POST", `${q(modC)}/attempts`, {
      deadline: "2099-01-01T00:00:00Z", timeLimitMinutes: 999, extended: true,
    });
    expect(res.statusCode).toBe(201);
    const cur = res.json().current;
    expect(cur.extended).toBe(false);
    expect((Date.parse(cur.deadline) - Date.parse(cur.startedAt)) / 60_000).toBeCloseTo(30, 1);

    const url = `${q(modC)}/attempts/${cur.id}`;
    const many = await Promise.all(Array.from({ length: 5 }, () => call("learner", "POST", `${url}/extend`, {})));
    for (const r of many) expect(r.statusCode).toBe(200);
    expect(new Set(many.map((r) => r.json().current.deadline)).size).toBe(1);
    const e = many[0]!.json().current;
    expect((Date.parse(e.deadline) - Date.parse(e.startedAt)) / 60_000).toBeCloseTo(60, 1);
    expect((await db.quizAttempt.findUniqueOrThrow({ where: { id: cur.id } })).extended).toBe(true);
    await call("learner", "POST", `${url}/submit`, {});
  });

  it("gives no certificate for a passed quiz while a required lesson is missing, and replays are harmless", async () => {
    // the quiz was passed in the second test; the lesson is still open
    expect(await loadCompletion(ids.learner, courseId)).toMatchObject({
      requiredLessons: 1, completedLessons: 0, requiredQuizzes: 1, passedQuizzes: 1, complete: false,
    });
    expect(await issueCertificate(enrollmentId)).toBe("not_complete");
    expect(await db.certificate.count({ where: { enrollmentId } })).toBe(0);

    const path = `/me/courses/${courseId}/lessons/${lessonId}/complete`;
    expect((await call("learner", "POST", path, {})).statusCode).toBe(200);
    expect((await call("learner", "POST", path, {})).statusCode).toBe(200);
    expect(await db.lessonProgress.count({ where: { userId: ids.learner, lessonId } })).toBe(1);

    expect((await loadCompletion(ids.learner, courseId)).complete).toBe(true);
    const results = await Promise.all([1, 2, 3].map(() => issueCertificate(enrollmentId)));
    expect(results.filter((r) => r === "issued")).toHaveLength(1);
    expect(await issueCertificate(enrollmentId)).toBe("exists");
    certCode = (await db.certificate.findFirstOrThrow({ where: { enrollmentId, supersededAt: null } })).code;
  });

  it("treats hostile answer text as plain text, refuses oversized or odd answers, and keeps a certificate through a later fail and a second pass", async () => {
    const { current } = await start("learner", modA); // attempt 3
    const [q1, q2, q3] = current.questions.map((x) => x.id);
    const url = `${q(modA)}/attempts/${current.id}`;

    const noLimit = await call("learner", "POST", `${url}/extend`, {});
    expect(noLimit.statusCode).toBe(409);
    expect(noLimit.json().error).toBe("no_time_limit");

    const hostile = "'; DROP TABLE quiz_attempt; -- {\"$ne\":1}";
    expect((await call("learner", "PUT", `${url}/answers`, { questionId: q3, answer: hostile })).statusCode).toBe(200);
    expect((await call("learner", "GET", url)).json().current.answers[q3!]).toBe(hostile);
    expect((await call("learner", "PUT", `${url}/answers`, { questionId: q3, answer: "x".repeat(100_000) })).statusCode).toBe(400);
    expect((await call("learner", "PUT", `${url}/answers`, { questionId: q3, answer: { $ne: 1 } })).statusCode).toBe(400);
    expect((await call("learner", "PUT", `${url}/answers`, { questionId: "not-a-uuid", answer: "a" })).statusCode).toBe(400);

    const failed = await call("learner", "POST", `${url}/submit`, {});
    expect(failed.json().result.attempt.passed).toBe(false);
    expect(await db.certificate.count({ where: { enrollmentId, supersededAt: null } })).toBe(1);
    expect(await issueCertificate(enrollmentId)).toBe("exists"); // the earlier pass still counts

    const again = await start("learner", modA); // attempt 4
    const aurl = `${q(modA)}/attempts/${again.current.id}`;
    await call("learner", "PUT", `${aurl}/answers`, { questionId: q1, answer: "a" });
    await call("learner", "PUT", `${aurl}/answers`, { questionId: q2, answer: true });
    expect((await call("learner", "POST", `${aurl}/submit`, {})).json().result.attempt.passed).toBe(true);

    const active = await db.certificate.findMany({ where: { enrollmentId, supersededAt: null } });
    expect(active).toHaveLength(1);
    expect(active[0]!.code).toBe(certCode);
  });

  it("refuses a certificate for an enrolment that does not exist or is not complete", async () => {
    expect(await issueCertificate(randomUUID())).toBe("not_found");
    expect(await issueCertificate(newcomerEnrollmentId)).toBe("not_complete");
    expect(await db.certificate.count({ where: { userId: ids.newcomer } })).toBe(0);
    expect((await call("newcomer", "GET", "/me/certificates")).json().certificates).toEqual([]);
  });

  it("keeps an issued certificate when a new required quiz is added later", async () => {
    const extra = await db.module.create({ data: { courseId, title: "Late", position: 9000 } });
    await makeQuiz(extra.id);
    expect((await loadCompletion(ids.learner, courseId)).complete).toBe(false);

    const cert = await db.certificate.findFirstOrThrow({ where: { enrollmentId, supersededAt: null } });
    expect(cert.code).toBe(certCode);
    expect((await call(null, "GET", `/verify/${certCode}`)).statusCode).toBe(200);
    expect((await call("learner", "GET", `/me/courses/${courseId}`)).json().completion.certificateId).toBe(cert.id);
  });

  it("answers every wrong or guessed verification code with the same plain 404", async () => {
    const guesses = [
      newCode(), newCode(), newCode(), newCode(), newCode(),
      `${certCode.slice(0, -1)}${certCode.endsWith("A") ? "B" : "A"}`, // one character off
      "short", "x".repeat(100), `${"a".repeat(31)}!`,
    ];
    const answers = await Promise.all(guesses.map((g) => call(null, "GET", `/verify/${encodeURIComponent(g)}`)));
    for (const a of answers) expect(a.statusCode).toBe(404);
    expect(new Set(answers.map((a) => a.body)).size).toBe(1);
    expect((await call(null, "GET", `/verify/${certCode}`)).statusCode).toBe(200);
  });
});