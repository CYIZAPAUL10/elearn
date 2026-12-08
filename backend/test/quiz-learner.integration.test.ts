import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";

const PREFIX = "E2E quiz learner";
const emails = {
  instructor: "e2e-instructor@example.test",
  admin: "e2e-admin@example.test",
  learner: "e2e-learner@example.test",
  newcomer: "e2e-newcomer@example.test",
};
type Who = keyof typeof emails;
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const rows = [
  {
    position: 1024, type: "single", prompt: "Pick right", points: 1, explanation: "Because A.",
    config: { options: [{ id: "a", text: "Right", correct: true }, { id: "b", text: "Wrong", correct: false }] },
  },
  { position: 2048, type: "truefalse", prompt: "Is it true?", points: 1, explanation: "It is true.", config: { answer: true } },
  { position: 3072, type: "short", prompt: "Capital?", points: 1, explanation: "Kigali.", config: { accepted: ["secretanswer"] } },
];

describe.skipIf(!process.env.AUTHZ_MATRIX)("learner quiz routes (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  let courseId = "", mainModule = "", limitedModule = "", draftModule = "", unlimitedModule = "", timedModule = "";

  async function call(who: Who, method: "GET" | "PUT" | "POST", path: string, body?: unknown) {
    const token = sessions[who];
    const headers: Record<string, string> = { cookie: `sid=${token}` };
    if (method !== "GET") {
      headers.origin = env.WEB_ORIGIN;
      headers["x-csrf-token"] = csrfTokenFor(token);
    }
    return app.inject({ method, url: `/api${path}`, headers, ...(body !== undefined ? { payload: body as object } : {}) });
  }
  const q = (m: string) => `/me/courses/${courseId}/modules/${m}/quiz`;

    async function makeQuiz(moduleId: string, over: { maxAttempts?: number | null; published?: boolean; timeLimitMinutes?: number }) {
    await db.quiz.create({
      data: {
        moduleId, title: "Quiz", passMark: 60, maxAttempts: over.maxAttempts ?? null,
        timeLimitMinutes: over.timeLimitMinutes ?? null,
        publishedAt: over.published === false ? null : new Date(),
        questions: { create: rows },
      },
    });
  }

  async function start(who: Who, m: string) {
    const res = await call(who, "POST", `${q(m)}/attempts`, {});
    return { res, current: res.json().current as { id: string; questions: { id: string }[] } };
  }

  beforeAll(async () => {
    await app.ready();
    await db.course.deleteMany({ where: { title: { startsWith: PREFIX } } });
    for (const who of Object.keys(emails) as Who[]) {
      const u = await db.user.findUnique({ where: { email: emails[who] } });
      if (!u) throw new Error(`${emails[who]} is missing. Run: npm run seed:e2e`);
      ids[who] = u.id;
      sessions[who] = await createSession(u.id);
    }
    const org = (await db.user.findUnique({ where: { id: ids.admin } }))!.organizationId!;
    const course = await db.course.create({
      data: {
        organizationId: org, title: `${PREFIX} course`, learningOutcome: "Outcome",
        createdBy: ids.instructor, state: "published", publishedAt: new Date(),
      },
    });
    courseId = course.id;
    await db.enrollment.create({ data: { userId: ids.learner, courseId, enrolledBy: ids.admin } });
    const mk = async (title: string, position: number) => (await db.module.create({ data: { courseId, title, position } })).id;
    mainModule = await mk("Main", 1024);
    limitedModule = await mk("Limited", 2048);
    draftModule = await mk("Draft", 3072);
    unlimitedModule = await mk("Unlimited", 4096);
    await makeQuiz(mainModule, {});
    await makeQuiz(limitedModule, { maxAttempts: 1 });
    await makeQuiz(draftModule, { published: false });
    await makeQuiz(unlimitedModule, {});
    timedModule = await mk("Timed", 5120);
    await makeQuiz(timedModule, { timeLimitMinutes: 30 });
  });

  afterAll(async () => {
    await db.course.deleteMany({ where: { title: { startsWith: PREFIX } } });
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
  });

  it("is visible only to an enrolled learner and only when published", async () => {
    expect((await call("learner", "GET", q(mainModule))).statusCode).toBe(200);
    expect((await call("newcomer", "GET", q(mainModule))).statusCode).toBe(404);
    expect((await call("instructor", "GET", q(mainModule))).statusCode).toBe(404);
    expect((await call("learner", "GET", q(draftModule))).statusCode).toBe(404);
    expect((await call("learner", "POST", `${q(draftModule)}/attempts`, {})).statusCode).toBe(404);
  });

  it("never sends questions or answers before an attempt starts, or answers during one", async () => {
    const info = await call("learner", "GET", q(mainModule));
    expect(info.json().quiz.questionCount).toBe(3);
    expect(info.body).not.toContain("Pick right");

    const { res } = await start("learner", mainModule);
    expect(res.statusCode).toBe(201);
    expect(res.body).toContain("Pick right");
    for (const secret of ["correct", "secretanswer", "accepted", "Because A.", "explanation"]) {
      expect(res.body).not.toContain(secret);
    }
  });

  it("resumes the attempt in progress, even when starts arrive at the same moment", async () => {
    const first = (await start("learner", mainModule)).current.id;
    const many = await Promise.all([1, 2, 3, 4].map(() => call("learner", "POST", `${q(mainModule)}/attempts`, {})));
    for (const r of many) expect(r.json().current.id).toBe(first);
    expect(await db.quizAttempt.count({ where: { userId: ids.learner, quiz: { moduleId: mainModule } } })).toBe(1);
  });

  it("saves answers, refuses bad ones, and loses none when saved at the same moment", async () => {
    const { current } = await start("learner", mainModule);
    const [q1, q2, q3] = current.questions.map((x) => x.id);
    const url = `${q(mainModule)}/attempts/${current.id}`;

    for (const bad of [{ questionId: q1, answer: "zzz" }, { questionId: q2, answer: "yes" }, { questionId: q3, answer: 5 }]) {
      expect((await call("learner", "PUT", `${url}/answers`, bad)).statusCode).toBe(400);
    }
    expect((await call("learner", "PUT", `${url}/answers`, { questionId: "11111111-1111-4111-8111-111111111111", answer: "a" })).statusCode).toBe(400);
    expect((await call("instructor", "PUT", `${url}/answers`, { questionId: q1, answer: "a" })).statusCode).toBe(404);

    const saves = await Promise.all([
      call("learner", "PUT", `${url}/answers`, { questionId: q1, answer: "a" }),
      call("learner", "PUT", `${url}/answers`, { questionId: q2, answer: false }),
      call("learner", "PUT", `${url}/answers`, { questionId: q3, answer: "Secretanswer" }),
    ]);
    for (const s of saves) expect(s.statusCode).toBe(200);
    const back = (await call("learner", "GET", url)).json();
    expect(back.current.answers).toEqual({ [q1!]: "a", [q2!]: false, [q3!]: "Secretanswer" });
  });

  it("scores once, shows right and wrong without the answers, and refuses changes afterwards", async () => {
        // This resumes the attempt the previous test left open: question 1 is saved right,
    // question 2 saved wrong, question 3 saved right. The form now sends question 2 as right
    // and question 3 as wrong, and the form wins over what was saved.
        const { current } = await start("learner", mainModule);
    const [q1, q2] = current.questions.map((x) => x.id);
    const url = `${q(mainModule)}/attempts/${current.id}`;
    const done = await call("learner", "POST", `${url}/submit`, { answers: { [q2!]: true, [current.questions[2]!.id]: "nope", junk: "x" } });
    expect(done.statusCode).toBe(200);
    const result = done.json().result;
    expect(result.attempt).toMatchObject({ status: "submitted", scorePct: 66, passed: true });
    expect(result.items.map((i: { correct: boolean }) => i.correct)).toEqual([true, true, false]);
    expect(done.body).toContain("Because A.");
    expect(done.body).not.toContain("secretanswer");

    const again = await call("learner", "POST", `${url}/submit`, { answers: { [q1!]: "a" } });
    expect(again.json().result.attempt.scorePct).toBe(66);
    expect((await call("learner", "PUT", `${url}/answers`, { questionId: q1, answer: "a" })).statusCode).toBe(409);
    expect((await call("instructor", "POST", `${url}/submit`, {})).statusCode).toBe(404);
  });

  it("enforces the attempt limit", async () => {
    const { current } = await start("learner", limitedModule);
    await call("learner", "POST", `${q(limitedModule)}/attempts/${current.id}/submit`, {});
    const second = await call("learner", "POST", `${q(limitedModule)}/attempts`, {});
    expect(second.statusCode).toBe(409);
    expect(second.json().error).toBe("no_attempts_left");
    expect((await call("learner", "GET", q(limitedModule))).json().attemptsLeft).toBe(0);
  });

  it("numbers new attempts one after another, even when started at the same moment", async () => {
    const { current } = await start("learner", unlimitedModule);
    await call("learner", "POST", `${q(unlimitedModule)}/attempts/${current.id}/submit`, {});
    const many = await Promise.all([1, 2, 3].map(() => call("learner", "POST", `${q(unlimitedModule)}/attempts`, {})));
    for (const r of many) expect([200, 201]).toContain(r.statusCode);
    const attempts = await db.quizAttempt.findMany({ where: { userId: ids.learner, quiz: { moduleId: unlimitedModule } }, orderBy: { number: "asc" } });
    expect(attempts.map((a) => a.number)).toEqual([1, 2]);
  });
    it("shows the quiz in the course outline with the learner's own status", async () => {
    const out = (await call("learner", "GET", `/me/courses/${courseId}`)).json();
    const quizOf = (m: string) => out.modules.find((x: { id: string }) => x.id === m)?.quiz;
    expect(quizOf(mainModule)).toMatchObject({ title: "Quiz", required: true, status: "passed" });
    expect(quizOf(limitedModule)).toMatchObject({ status: "not_passed" });
    expect(quizOf(unlimitedModule)).toMatchObject({ status: "in_progress" });
    // an unpublished quiz is not shown, and a module with nothing for learners is left out
    expect(out.modules.find((x: { id: string }) => x.id === draftModule)).toBeUndefined();
    expect(JSON.stringify(out)).not.toContain("secretanswer");
  });
    it("gives a timed attempt a deadline from the server, and doubles it once on request", async () => {
    const { current } = await start("learner", timedModule);
    const url = `${q(timedModule)}/attempts/${current.id}`;
    const view = (await call("learner", "GET", url)).json().current;
    expect(view.timeLimitMinutes).toBe(30);
    expect(view.extended).toBe(false);
    expect((Date.parse(view.deadline) - Date.parse(view.startedAt)) / 60_000).toBeCloseTo(30, 1);
    expect(Date.parse(view.serverNow)).toBeGreaterThan(Date.parse(view.startedAt) - 1);

    const ext = await call("learner", "POST", `${url}/extend`, {});
    expect(ext.statusCode).toBe(200);
    const e = ext.json().current;
    expect(e.extended).toBe(true);
    expect((Date.parse(e.deadline) - Date.parse(e.startedAt)) / 60_000).toBeCloseTo(60, 1);
    const again = await call("learner", "POST", `${url}/extend`, {});
    expect(again.json().current.deadline).toBe(e.deadline);
    expect((await call("instructor", "POST", `${url}/extend`, {})).statusCode).toBe(404);
    await call("learner", "POST", `${url}/submit`, {});
  });

  it("submits the saved answers when time runs out, and ignores what arrives later", async () => {
    const { current } = await start("learner", timedModule);
    const q1 = current.questions[0]!.id;
    const url = `${q(timedModule)}/attempts/${current.id}`;
    await call("learner", "PUT", `${url}/answers`, { questionId: q1, answer: "a" });

    await db.quizAttempt.update({ where: { id: current.id }, data: { deadline: new Date(Date.now() - 5 * 60_000) } });
    const late = await call("learner", "PUT", `${url}/answers`, { questionId: q1, answer: "b" });
    expect(late.statusCode).toBe(409);
    expect(late.json().error).toBe("time_up");

    const view = (await call("learner", "GET", url)).json();
    expect(view.status).toBe("submitted");
    expect(view.result.timedOut).toBe(true);
    expect(view.result.items[0].correct).toBe(true); // the saved "a", not the late "b"

    const sent = await call("learner", "POST", `${url}/submit`, { answers: { [q1!]: "b" } });
    expect(sent.json().result.items[0].correct).toBe(true);

    const next = await start("learner", timedModule); // time-outs do not block a new attempt
    expect(next.res.statusCode).toBe(201);
    await call("learner", "POST", `${q(timedModule)}/attempts/${next.current.id}/submit`, {});
  });

  it("still accepts the last save and submit inside the grace period", async () => {
    const { current } = await start("learner", timedModule);
    const q1 = current.questions[0]!.id;
    const url = `${q(timedModule)}/attempts/${current.id}`;
    await db.quizAttempt.update({ where: { id: current.id }, data: { deadline: new Date(Date.now() - 1000) } });
    expect((await call("learner", "PUT", `${url}/answers`, { questionId: q1, answer: "a" })).statusCode).toBe(200);
    const done = await call("learner", "POST", `${url}/submit`, { answers: { [q1!]: "a" } });
    expect(done.statusCode).toBe(200);
    expect(done.json().result.timedOut).toBe(false);
    expect(done.json().result.items[0].correct).toBe(true);
  });

  it("never closes an extended attempt by the clock, and marks a very late submission", async () => {
    const { current } = await start("learner", timedModule);
    const q1 = current.questions[0]!.id;
    const url = `${q(timedModule)}/attempts/${current.id}`;
    await call("learner", "POST", `${url}/extend`, {});
    await db.quizAttempt.update({ where: { id: current.id }, data: { deadline: new Date(Date.now() - 60 * 60_000) } });

    expect((await call("learner", "GET", url)).json().status).toBe("in_progress");
    expect((await call("learner", "PUT", `${url}/answers`, { questionId: q1, answer: "a" })).statusCode).toBe(200);
    const done = await call("learner", "POST", `${url}/submit`, {});
    expect(done.json().result).toMatchObject({ timedOut: false, late: true });
  });

  it("refuses more time once the time is up", async () => {
    const { current } = await start("learner", timedModule);
    const url = `${q(timedModule)}/attempts/${current.id}`;
    await db.quizAttempt.update({ where: { id: current.id }, data: { deadline: new Date(Date.now() - 5 * 60_000) } });
    const r = await call("learner", "POST", `${url}/extend`, {});
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe("time_up");
    expect((await call("learner", "GET", url)).json().status).toBe("submitted");
  });
});