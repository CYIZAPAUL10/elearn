import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";

// Every database test file uses its own title prefix, so cleaning up after one
// file can never delete another file's data.
const PREFIX = "E2E learning";

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const emails = {
  instructor: "e2e-instructor@example.test",
  admin: "e2e-admin@example.test",
  learner: "e2e-learner@example.test",
  newcomer: "e2e-newcomer@example.test",
};
type Who = keyof typeof emails;
type CourseRow = {
  id: string;
  totalLessons: number;
  completedRequired: number;
  percent: number;
  continueLessonId: string | null;
};

describe.skipIf(!process.env.AUTHZ_MATRIX)("learner access and progress (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  let courseId = "", draftId = "", l1 = "", l2 = "", l3 = "";

  async function call(who: Who, method: "GET" | "POST", url: string, body?: unknown) {
    const token = sessions[who];
    const headers: Record<string, string> = { cookie: `sid=${token}` };
    if (method !== "GET") {
      headers.origin = env.WEB_ORIGIN;
      headers["x-csrf-token"] = csrfTokenFor(token);
    }
    return app.inject({ method, url: `/api${url}`, headers, ...(body !== undefined ? { payload: body as object } : {}) });
  }

  // The learner may be enrolled in other courses too (the demo course, for
  // example), so every check looks at this test's own course by id.
  async function courseList(who: Who) {
    return (await call(who, "GET", "/me/courses")).json().courses as CourseRow[];
  }
  async function myCourse(who: Who) {
    return (await courseList(who)).find((c) => c.id === courseId);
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

    const mk = async (title: string, published: boolean) => {
      const course = await db.course.create({
        data: {
          organizationId: org, title, learningOutcome: "Outcome", createdBy: ids.instructor,
          state: published ? "published" : "draft", publishedAt: published ? new Date() : null,
        },
      });
      const mod = await db.module.create({ data: { courseId: course.id, title: "Module", position: 1024 } });
      const lesson = async (title: string, position: number, publishedText: string | null, draftText: string) =>
        db.lesson.create({
          data: {
            moduleId: mod.id, title, position, body: doc(draftText),
            ...(publishedText ? { publishedBody: doc(publishedText), publishedVersion: 1, publishedAt: new Date() } : {}),
          },
        });
      return { course, lesson };
    };

    const live = await mk(`${PREFIX} published`, true);
    courseId = live.course.id;
    l1 = (await live.lesson("L1", 1024, "PUBLISHED one", "DRAFT one")).id;
    l2 = (await live.lesson("L2", 2048, "PUBLISHED two", "DRAFT two")).id;
    l3 = (await live.lesson("L3 unpublished", 3072, null, "DRAFT three")).id;
    draftId = (await mk(`${PREFIX} draft`, false)).course.id;

    await db.enrollment.create({ data: { userId: ids.learner, courseId, enrolledBy: ids.admin } });
    await db.enrollment.create({ data: { userId: ids.learner, courseId: draftId, enrolledBy: ids.admin } });
  }, 120_000);

  afterAll(async () => {
    await db.course.deleteMany({ where: { title: { startsWith: PREFIX } } });
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
    await db.$disconnect();
  }, 120_000);

  it("shows an enrolled learner published courses, and not drafts", async () => {
    const list = await courseList("learner");
    const listed = list.map((c) => c.id);
    expect(listed).toContain(courseId);
    expect(listed).not.toContain(draftId);

    const mine = list.find((c) => c.id === courseId)!;
    expect(mine.totalLessons).toBe(2);
    expect(mine.percent).toBe(0);
    expect(mine.continueLessonId).toBe(l1);
  }, 60_000);

  it("gives the same not-found answer for a draft, a stranger and an unknown course", async () => {
    expect((await call("learner", "GET", `/me/courses/${draftId}`)).statusCode).toBe(404);
    expect((await call("newcomer", "GET", `/me/courses/${courseId}`)).statusCode).toBe(404);
    expect((await call("admin", "GET", `/me/courses/${courseId}`)).statusCode).toBe(404);
    const others = (await courseList("newcomer")).map((c) => c.id);
    expect(others).not.toContain(courseId);
    expect(others).not.toContain(draftId);
  }, 60_000);

  it("serves the published copy, never the working copy or unpublished lessons", async () => {
    const r = await call("learner", "GET", `/me/courses/${courseId}/lessons/${l1}`);
    expect(r.statusCode).toBe(200);
    const body = JSON.stringify(r.json().lesson.body);
    expect(body).toContain("PUBLISHED one");
    expect(body).not.toContain("DRAFT");
    expect(r.json().position).toEqual({ number: 1, total: 2 });
    expect(r.json().previous).toBeNull();
    expect(r.json().next.id).toBe(l2);
    expect(r.json().modules[0].lessons.map((l: { id: string }) => l.id)).toEqual([l1, l2]);
    

    expect((await call("learner", "GET", `/me/courses/${courseId}/lessons/${l3}`)).statusCode).toBe(404);
    expect((await call("newcomer", "GET", `/me/courses/${courseId}/lessons/${l1}`)).statusCode).toBe(404);
    const outline = (await call("learner", "GET", `/me/courses/${courseId}`)).json();
    expect(outline.modules[0].lessons.map((l: { id: string }) => l.id)).toEqual([l1, l2]);
    expect(r.json().videos).toEqual({});
  }, 60_000);

  it("tracks progress: opening starts a lesson, completing is idempotent and never goes back", async () => {
    expect((await myCourse("learner"))!.completedRequired).toBe(0);

    expect((await call("learner", "POST", `/me/courses/${courseId}/lessons/${l1}/complete`)).statusCode).toBe(200);
    expect((await call("learner", "POST", `/me/courses/${courseId}/lessons/${l1}/complete`)).statusCode).toBe(200);
    const afterOne = (await myCourse("learner"))!;
    expect(afterOne.completedRequired).toBe(1);
    expect(afterOne.percent).toBe(50);
    expect(afterOne.continueLessonId).toBe(l2);

    // Reopening a finished lesson must not mark it unfinished.
    const again = await call("learner", "GET", `/me/courses/${courseId}/lessons/${l1}`);
    expect(again.json().lesson.status).toBe("complete");
    expect((await myCourse("learner"))!.completedRequired).toBe(1);

    expect((await call("learner", "POST", `/me/courses/${courseId}/lessons/${l2}/complete`)).statusCode).toBe(200);
    expect((await myCourse("learner"))!.percent).toBe(100);
  }, 60_000);

  it("refuses to complete lessons the learner cannot see", async () => {
    expect((await call("learner", "POST", `/me/courses/${courseId}/lessons/${l3}/complete`)).statusCode).toBe(404);
    expect((await call("newcomer", "POST", `/me/courses/${courseId}/lessons/${l1}/complete`)).statusCode).toBe(404);
    expect(await db.lessonProgress.count({ where: { userId: ids.newcomer } })).toBe(0);
  }, 60_000);
    it("completes a lesson with one video automatically, and refuses it for other lessons", async () => {
    const org = (await db.user.findUnique({ where: { id: ids.admin } }))!.organizationId!;
    const course = await db.course.create({
      data: {
        organizationId: org, title: `${PREFIX} video`, learningOutcome: "Outcome",
        createdBy: ids.instructor, state: "published", publishedAt: new Date(),
      },
    });
    const mod = await db.module.create({ data: { courseId: course.id, title: "Module", position: 1024 } });
    const video = { type: "doc", content: [{ type: "video", attrs: { videoId: "22222222-2222-4222-8222-222222222222" } }] };
    const mk = (title: string, position: number, body: unknown) =>
      db.lesson.create({
        data: { moduleId: mod.id, title, position, body: body as object, publishedBody: body as object, publishedVersion: 1, publishedAt: new Date() },
      });
    const withVideo = await mk("Video", 1024, video);
    const plain = await mk("Plain", 2048, doc("Just text"));
    await db.enrollment.create({ data: { userId: ids.learner, courseId: course.id, enrolledBy: ids.admin } });

    const url = (l: string) => `/me/courses/${course.id}/lessons/${l}/complete`;
    expect((await call("learner", "POST", url(plain.id), { auto: true })).statusCode).toBe(400);
    expect((await call("learner", "POST", url(withVideo.id), { auto: true })).statusCode).toBe(200);
    const row = await db.lessonProgress.findFirst({ where: { userId: ids.learner, lessonId: withVideo.id } });
    expect(row?.status).toBe("complete");
    expect(row?.completionMethod).toBe("auto");
    expect(await db.lessonProgress.count({ where: { userId: ids.learner, lessonId: plain.id } })).toBe(0);
  }, 60_000);
});