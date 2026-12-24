import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";

const ID = "11111111-1111-4111-8111-111111111111";
const doc = (...content: unknown[]) => ({ type: "doc", content });
const para = (text: string, attrs?: object) => ({
  type: "paragraph", ...(attrs ? { attrs } : {}), content: [{ type: "text", text }],
});
const image = (alt: string) => ({ type: "image", attrs: { assetId: ID, alt, decorative: false } });

const emails = {
  instructor: "e2e-instructor@example.test",
  instructor2: "e2e-instructor2@example.test",
  admin: "e2e-admin@example.test",
  learner: "e2e-learner@example.test",
  newcomer: "e2e-newcomer@example.test",
};
type Who = keyof typeof emails;
type Method = "GET" | "POST" | "PATCH" | "DELETE";

describe.skipIf(!process.env.AUTHZ_MATRIX)("courses, structure and publishing (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const userIds = {} as Record<Who, string>;
  let courseId = "", modA = "", modB = "", a1 = "", a2 = "", b1 = "";

  async function call(who: Who, method: Method, url: string, body?: unknown) {
    const token = sessions[who];
    const headers: Record<string, string> = { cookie: `sid=${token}` };
    if (method !== "GET") {
      headers.origin = env.WEB_ORIGIN;
      headers["x-csrf-token"] = csrfTokenFor(token);
    }
    return app.inject({ method, url: `/api${url}`, headers, ...(body !== undefined ? { payload: body as object } : {}) });
  }
  const getLesson = async (id: string) => (await call("instructor", "GET", `/courses/${courseId}/lessons/${id}`)).json().lesson;
  async function saveBody(id: string, body: unknown) {
    const { version } = await getLesson(id);
    return call("instructor", "PATCH", `/courses/${courseId}/lessons/${id}`, { version, body });
  }
  async function order() {
    const r = (await call("instructor", "GET", `/courses/${courseId}`)).json();
    return {
      modules: r.modules.map((m: { id: string }) => m.id) as string[],
      lessons: Object.fromEntries(r.modules.map((m: { id: string; lessons: { id: string }[] }) => [m.id, m.lessons.map((l) => l.id)])) as Record<string, string[]>,
      course: r.course,
      all: r.modules.flatMap((m: { lessons: unknown[] }) => m.lessons) as { id: string; hasUnpublishedChanges: boolean }[],
    };
  }

  beforeAll(async () => {
    await app.ready();
    await db.certificate.deleteMany({ where: { course: { title: { startsWith: "E2E " } } } });
    await db.course.deleteMany({ where: { title: { startsWith: "E2E " } } });
    for (const who of Object.keys(emails) as Who[]) {
      const user = await db.user.findUnique({ where: { email: emails[who] } });
      if (!user) throw new Error(`${emails[who]} is missing. Run: npm run seed:e2e`);
      userIds[who] = user.id;
      sessions[who] = await createSession(user.id);
    }
  }, 120_000);

  afterAll(async () => {
    await db.certificate.deleteMany({ where: { course: { title: { startsWith: "E2E " } } } });
    await db.course.deleteMany({ where: { title: { startsWith: "E2E " } } });
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
    await db.$disconnect();
  }, 120_000);

  it("an instructor creates a course; other instructors cannot see or change it, admins can", async () => {
    const created = await call("instructor", "POST", "/courses", { title: "E2E Course", description: "Test" });
    expect(created.statusCode).toBe(201);
    courseId = created.json().course.id;

    for (const [method, url, body] of [
      ["GET", `/courses/${courseId}`, undefined],
      ["PATCH", `/courses/${courseId}`, { title: "Hijack" }],
      ["POST", `/courses/${courseId}/publish`, {}],
      ["POST", `/courses/${courseId}/modules`, { title: "x" }],
      ["POST", `/courses/${courseId}/archive`, undefined],
    ] as [Method, string, unknown][]) {
      expect((await call("instructor2", method, url, body)).statusCode, `${method} ${url}`).toBe(404);
    }
    expect((await call("admin", "GET", `/courses/${courseId}`)).statusCode).toBe(200);

    const mine = (await call("instructor", "GET", "/courses")).json().courses.map((c: { id: string }) => c.id);
    const others = (await call("instructor2", "GET", "/courses")).json().courses.map((c: { id: string }) => c.id);
    const all = (await call("admin", "GET", "/courses")).json().courses.map((c: { id: string }) => c.id);
    expect(mine).toContain(courseId);
    expect(others).not.toContain(courseId);
    expect(all).toContain(courseId);

    expect((await call("learner", "POST", "/courses", { title: "E2E nope" })).statusCode).toBe(403);
    expect((await call("newcomer", "POST", "/courses", { title: "E2E nope" })).statusCode).toBe(403);
  }, 60_000);

  it("builds modules and lessons and reorders them with move up and move down", async () => {
    const mk = async (path: string, title: string) =>
      (await call("instructor", "POST", path, { title })).json();
    modA = (await mk(`/courses/${courseId}/modules`, "Module A")).module.id;
    modB = (await mk(`/courses/${courseId}/modules`, "Module B")).module.id;
    a1 = (await mk(`/courses/${courseId}/modules/${modA}/lessons`, "A1")).lesson.id;
    a2 = (await mk(`/courses/${courseId}/modules/${modA}/lessons`, "A2")).lesson.id;
    b1 = (await mk(`/courses/${courseId}/modules/${modB}/lessons`, "B1")).lesson.id;

    expect((await order()).modules).toEqual([modA, modB]);
    expect((await order()).lessons[modA]).toEqual([a1, a2]);

    expect((await call("instructor", "POST", `/courses/${courseId}/lessons/${a2}/move`, { direction: "up" })).json().moved).toBe(true);
    expect((await order()).lessons[modA]).toEqual([a2, a1]);
    expect((await call("instructor", "POST", `/courses/${courseId}/lessons/${a2}/move`, { direction: "up" })).json().moved).toBe(false);

    await call("instructor", "POST", `/courses/${courseId}/modules/${modB}/move`, { direction: "up" });
    expect((await order()).modules).toEqual([modB, modA]);
    await call("instructor", "POST", `/courses/${courseId}/modules/${modB}/move`, { direction: "down" });
    expect((await order()).modules).toEqual([modA, modB]);

    const video = await call("instructor", "POST", `/courses/${courseId}/modules/${modA}/lessons`, { title: "V", type: "video" });
    expect(video.statusCode).toBe(400);
  }, 120_000);

  it("saves with version checks, keeps revisions, and refuses content that is not allowed", async () => {
    const first = await getLesson(a1);
    expect(first.version).toBe(1);

    const ok = await call("instructor", "PATCH", `/courses/${courseId}/lessons/${a1}`, { version: 1, body: doc(para("Hello")) });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().lesson.version).toBe(2);

    const stale = await call("instructor", "PATCH", `/courses/${courseId}/lessons/${a1}`, { version: 1, body: doc(para("Other")) });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error).toBe("version_conflict");
    expect(stale.json().currentVersion).toBe(2);

    const strike = doc({ type: "paragraph", content: [{ type: "text", text: "old", marks: [{ type: "strike" }] }] });
    const refused = await call("instructor", "PATCH", `/courses/${courseId}/lessons/${a1}`, { version: 2, body: strike });
    expect(refused.statusCode).toBe(400);
    expect((await getLesson(a1)).version).toBe(2);

    expect(await db.lessonRevision.count({ where: { lessonId: a1 } })).toBe(1);
  }, 60_000);

  it("the publish gate blocks errors, asks for acknowledgment of warnings, then publishes", async () => {
    const empty = await call("instructor", "POST", `/courses/${courseId}/publish`, {});
    expect(empty.statusCode).toBe(422);
    expect(empty.json().courseIssues.map((i: { rule: string }) => i.rule)).toContain("COURSE_NO_OUTCOME");

    await call("instructor", "PATCH", `/courses/${courseId}`, { learningOutcome: "Use a screen reader to read a lesson." });
    await saveBody(a1, doc(image(""), para("Hello")));
    await saveBody(a2, doc(para("Short text.")));
    await saveBody(b1, doc(para("Short text.")));

    const blocked = await call("instructor", "POST", `/courses/${courseId}/publish`, {});
    expect(blocked.statusCode).toBe(422);
    const rules = blocked.json().lessons.flatMap((l: { issues: { rule: string }[] }) => l.issues.map((i) => i.rule));
    expect(rules).toContain("IMAGE_NO_ALT");

    await saveBody(a1, doc(image("A chart of enrolment by month"), para("Hello", { textAlign: "justify" })));
    const warn = await call("instructor", "POST", `/courses/${courseId}/publish`, {});
    expect(warn.statusCode).toBe(409);
    expect(warn.json().error).toBe("warnings_need_acknowledgment");
    expect((await order()).course.state).toBe("draft");

    const done = await call("instructor", "POST", `/courses/${courseId}/publish`, { acknowledgeWarnings: true });
    expect(done.statusCode).toBe(200);
    expect(done.json().publishVersion).toBe(1);

    const after = await order();
    expect(after.course.state).toBe("published");
    expect(after.all.every((l) => !l.hasUnpublishedChanges)).toBe(true);
    const published = await db.lesson.findUnique({ where: { id: a1 } });
    expect(published?.publishedBody).toEqual(published?.body);

    const log = await db.auditLog.findFirst({ where: { action: "course.published", entityId: courseId } });
    expect(JSON.stringify(log?.metadata)).toContain("JUSTIFIED_TEXT");
  }, 120_000);

  it("edits after publishing stay a draft until the course is published again", async () => {
    const before = await db.lesson.findUnique({ where: { id: a1 } });
    expect((await saveBody(a1, doc(para("Edited after publishing.")))).statusCode).toBe(200);

    const after = await order();
    expect(after.all.find((l) => l.id === a1)?.hasUnpublishedChanges).toBe(true);
    const now = await db.lesson.findUnique({ where: { id: a1 } });
    expect(now?.publishedBody).toEqual(before?.publishedBody);
    expect(now?.body).not.toEqual(now?.publishedBody);
  }, 60_000);

  it("deleting a published lesson needs confirmation", async () => {
    const plain = await call("instructor", "DELETE", `/courses/${courseId}/lessons/${a2}`);
    expect(plain.statusCode).toBe(409);
    expect(plain.json().error).toBe("needs_confirmation");

    expect((await call("instructor", "DELETE", `/courses/${courseId}/lessons/${a2}?confirm=1`)).statusCode).toBe(204);
    expect((await call("instructor", "GET", `/courses/${courseId}/lessons/${a2}`)).statusCode).toBe(404);
    expect((await order()).lessons[modA]).toEqual([a1]);
  }, 60_000);

  it("only admins enrol people, and only members of the NGO", async () => {
    const path = `/courses/${courseId}/enrollments`;
    expect((await call("instructor", "POST", path, { userId: userIds.learner })).statusCode).toBe(403);
    expect((await call("instructor", "GET", path)).statusCode).toBe(403);

    expect((await call("admin", "POST", path, { userId: userIds.learner })).statusCode).toBe(201);
    expect((await call("admin", "POST", path, { userId: userIds.learner })).statusCode).toBe(200);
    expect((await call("admin", "POST", path, { userId: userIds.newcomer })).statusCode).toBe(404);

    const list = (await call("admin", "GET", path)).json().enrollments;
    expect(list).toHaveLength(1);
    expect(list[0].user.id).toBe(userIds.learner);
  }, 60_000);
});