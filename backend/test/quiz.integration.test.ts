import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";

const PREFIX = "E2E quiz";
const emails = {
  instructor: "e2e-instructor@example.test",
  admin: "e2e-admin@example.test",
  learner: "e2e-learner@example.test",
};
type Who = keyof typeof emails;
vi.setConfig({ testTimeout: 60_000 });
const choice = (prompt: string, ok = true) => ({
  type: "single", prompt, points: 1,
  options: [{ id: "a", text: "A", correct: ok }, { id: "b", text: "B", correct: false }],
});
const settings = { title: "Module quiz", passMark: 70 };

describe.skipIf(!process.env.AUTHZ_MATRIX)("quiz routes (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  let courseId = "", moduleId = "", otherModuleId = "";

  async function call(who: Who, method: "GET" | "PUT" | "POST", path: string, body?: unknown) {
    const token = sessions[who];
    const headers: Record<string, string> = { cookie: `sid=${token}` };
    if (method !== "GET") {
      headers.origin = env.WEB_ORIGIN;
      headers["x-csrf-token"] = csrfTokenFor(token);
    }
    return app.inject({ method, url: `/api${path}`, headers, ...(body !== undefined ? { payload: body as object } : {}) });
  }
  const url = (m = moduleId) => `/courses/${courseId}/modules/${m}/quiz`;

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
      data: { organizationId: org, title: `${PREFIX} course`, learningOutcome: "Outcome", createdBy: ids.instructor },
    });
    courseId = course.id;
    moduleId = (await db.module.create({ data: { courseId, title: "One", position: 1024 } })).id;
    otherModuleId = (await db.module.create({ data: { courseId, title: "Two", position: 2048 } })).id;
  }, 60_000);

  afterAll(async () => {
    await db.course.deleteMany({ where: { title: { startsWith: PREFIX } } });
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
  });

  it("starts empty, and a learner cannot read or change it", async () => {
    expect((await call("instructor", "GET", url())).json().quiz).toBeNull();
    expect((await call("learner", "GET", url())).statusCode).toBe(403);
    expect((await call("learner", "PUT", url(), { ...settings, questions: [] })).statusCode).toBe(403);
  });

  it("saves a draft with an unfinished question, reports it, and refuses to publish it", async () => {
    const draft = { ...settings, questions: [choice("Pick A"), { ...choice(""), options: [] }] };
    const saved = await call("instructor", "PUT", url(), draft);
    expect(saved.statusCode).toBe(200);
    expect(saved.json().quiz.questions).toHaveLength(2);
    expect(saved.json().problems[0].question).toBe(2);

    const refused = await call("instructor", "POST", `${url()}/publish`, {});
    expect(refused.statusCode).toBe(422);
    expect(refused.json().error).toBe("question_problems");
  });

  it("publishes once complete, then refuses to save an incomplete question while published", async () => {
    expect((await call("instructor", "PUT", url(), { ...settings, questions: [choice("Pick A")] })).statusCode).toBe(200);
    const pub = await call("instructor", "POST", `${url()}/publish`, {});
    expect(pub.statusCode).toBe(200);
    expect(pub.json().quiz.published).toBe(true);

    const bad = await call("instructor", "PUT", url(), { ...settings, questions: [choice("Pick A"), choice("")] });
        expect(bad.statusCode).toBe(422);
    expect((await call("instructor", "POST", `${url()}/unpublish`, {})).json().quiz.published).toBe(false);
  });

  it("replaces the question list on every save", async () => {
    await call("instructor", "PUT", url(), { ...settings, questions: [choice("One"), choice("Two"), choice("Three")] });
    await call("instructor", "PUT", url(), { ...settings, questions: [choice("Only")] });
    const q = (await call("instructor", "GET", url())).json().quiz;
    expect(q.questions.map((x: { prompt: string }) => x.prompt)).toEqual(["Only"]);
  });

  it("an empty quiz cannot be published", async () => {
    await call("instructor", "PUT", url(otherModuleId), { ...settings, questions: [] });
    const r = await call("instructor", "POST", `${url(otherModuleId)}/publish`, {});
    expect(r.statusCode).toBe(422);
    expect(r.json().error).toBe("quiz_empty");
  });

  it("locks the questions once a learner has started, but not the settings", async () => {
    const quiz = await db.quiz.findUniqueOrThrow({ where: { moduleId } });
    await db.quizAttempt.create({ data: { quizId: quiz.id, userId: ids.learner, number: 1 } });

    const changed = await call("instructor", "PUT", url(), { ...settings, questions: [choice("Different")] });
    expect(changed.statusCode).toBe(409);
    expect(changed.json().error).toBe("quiz_locked");

    const same = await call("instructor", "PUT", url(), { ...settings, passMark: 50, questions: [choice("Only")] });
    expect(same.statusCode).toBe(200);
    expect(same.json().quiz).toMatchObject({ passMark: 50, locked: true });
  });
});