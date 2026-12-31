import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";

const ROLES = ["anonymous", "newcomer", "learner", "instructor", "admin"] as const;
type Role = (typeof ROLES)[number];
type Expected = [number, number, number, number, number];

const EMAIL: Record<Exclude<Role, "anonymous">, string> = {
  newcomer: "e2e-newcomer@example.test",
  learner: "e2e-learner@example.test",
  instructor: "e2e-instructor@example.test",
  admin: "e2e-admin@example.test",
};

type Endpoint = {
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  route: string; // the pattern, used to check that no route is missing
  url: string; // a concrete request
  body?: object;
  fresh?: boolean; // use a throwaway session (the call ends the session)
  expect: Expected;
};

const UUID = "11111111-1111-4111-8111-111111111111";
const ALL = (n: number): Expected => [n, n, n, n, n];
const ADMIN_ONLY = (admin: number): Expected => [401, 403, 403, 403, admin];
const STAFF = (ok: number): Expected => [401, 403, 403, ok, ok];
// Admin calls use harmless requests (invalid body or unknown id): they prove the
// request passed authorization (400/404) without creating anything.
export const ENDPOINTS: Endpoint[] = [
  { method: "GET", route: "/api/health", url: "/api/health", expect: ALL(200) },
  { method: "GET", route: "/api/health/db", url: "/api/health/db", expect: ALL(200) },
  { method: "POST", route: "/api/auth/register", url: "/api/auth/register", body: {}, expect: ALL(400) },
  { method: "POST", route: "/api/auth/login", url: "/api/auth/login", body: {}, expect: ALL(400) },
  { method: "POST", route: "/api/auth/logout", url: "/api/auth/logout", fresh: true, expect: ALL(204) },
  { method: "GET", route: "/api/auth/me", url: "/api/auth/me", expect: [401, 200, 200, 200, 200] },
  { method: "GET", route: "/api/auth/csrf", url: "/api/auth/csrf", expect: [401, 200, 200, 200, 200] },
  { method: "GET", route: "/api/auth/google/start", url: "/api/auth/google/start", expect: ALL(302) },
  { method: "GET", route: "/api/auth/google/callback", url: "/api/auth/google/callback?error=access_denied", expect: ALL(302) },
  { method: "POST", route: "/api/auth/forgot-password", url: "/api/auth/forgot-password", body: {}, expect: ALL(400) },
  { method: "POST", route: "/api/auth/reset-password", url: "/api/auth/reset-password", body: { identifier: "x", code: "x", password: "short" }, expect: ALL(400) },
  { method: "POST", route: "/api/orgs/current/invitations", url: "/api/orgs/current/invitations", body: {}, expect: ADMIN_ONLY(400) },
  { method: "GET", route: "/api/orgs/current/invitations", url: "/api/orgs/current/invitations", expect: ADMIN_ONLY(200) },
  { method: "GET", route: "/api/invitations/:token", url: "/api/invitations/short-token", expect: ALL(404) },
  { method: "POST", route: "/api/invitations/:token/accept", url: "/api/invitations/short-token/accept", body: {}, expect: ALL(404) },
  { method: "GET", route: "/api/orgs/current", url: "/api/orgs/current", expect: [401, 200, 200, 200, 200] },
  { method: "POST", route: "/api/orgs/current/join-codes", url: "/api/orgs/current/join-codes", body: { maxUses: 0 }, expect: ADMIN_ONLY(400) },
  { method: "GET", route: "/api/orgs/current/join-codes", url: "/api/orgs/current/join-codes", expect: ADMIN_ONLY(200) },
  { method: "POST", route: "/api/orgs/current/join-codes/:id/revoke", url: `/api/orgs/current/join-codes/${UUID}/revoke`, expect: ADMIN_ONLY(404) },
  { method: "POST", route: "/api/me/join-organization", url: "/api/me/join-organization", body: { code: "AAAA-BBBB" }, expect: [401, 404, 409, 409, 409] },
  { method: "GET", route: "/api/orgs/current/members", url: "/api/orgs/current/members", expect: ADMIN_ONLY(200) },
  { method: "POST", route: "/api/orgs/current/members", url: "/api/orgs/current/members", body: {}, expect: [401, 403, 403, 403, 400] },
  { method: "POST", route: "/api/orgs/current/members/:id/details", url: `/api/orgs/current/members/${UUID}/details`, body: {}, expect: [401, 403, 403, 403, 400] },
  { method: "POST", route: "/api/orgs/current/members/:id/password", url: `/api/orgs/current/members/${UUID}/password`, body: {}, expect: [401, 403, 403, 403, 400] },
  { method: "POST", route: "/api/orgs/current/members/:id/delete", url: `/api/orgs/current/members/${UUID}/delete`, body: {}, expect: [401, 403, 403, 403, 400] },
  { method: "POST", route: "/api/me/password", url: "/api/me/password", body: {}, expect: [401, 400, 400, 400, 400] },
  { method: "POST", route: "/api/orgs/current/members/:id/reset-code", url: `/api/orgs/current/members/${UUID}/reset-code`, expect: ADMIN_ONLY(404) },
  { method: "POST", route: "/api/orgs/current/members/:id/roles", url: `/api/orgs/current/members/${UUID}/roles`, body: { roles: ["learner"] }, expect: ADMIN_ONLY(404) },
  { method: "POST", route: "/api/orgs/current/members/:id/disable", url: `/api/orgs/current/members/${UUID}/disable`, expect: ADMIN_ONLY(404) },
  { method: "POST", route: "/api/orgs/current/members/:id/enable", url: `/api/orgs/current/members/${UUID}/enable`, expect: ADMIN_ONLY(404) },
  // The AT opt-in is off by default, so every signed-in person gets "not found".
  { method: "GET", route: "/api/me/at-profile", url: "/api/me/at-profile", expect: [401, 404, 404, 404, 404] },
  { method: "POST", route: "/api/me/at-profile", url: "/api/me/at-profile", body: { selection: ["none"], agree: true }, expect: [401, 404, 404, 404, 404] },
  { method: "POST", route: "/api/me/at-profile/withdraw", url: "/api/me/at-profile/withdraw", expect: [401, 404, 404, 404, 404] },
  { method: "GET", route: "/api/orgs/current/at-summary", url: "/api/orgs/current/at-summary", expect: ADMIN_ONLY(404) },
  // An empty name is sent on purpose: it is refused (400), so this test never renames anyone.
  { method: "POST", route: "/api/me/display-name", url: "/api/me/display-name", body: { displayName: "" }, expect: [401, 400, 400, 400, 400] },
  { method: "GET", route: "/api/me/data-export", url: "/api/me/data-export", expect: [401, 200, 200, 200, 200] },
  { method: "GET", route: "/api/me/delete-account", url: "/api/me/delete-account", expect: [401, 200, 200, 200, 200] },
  // An empty phrase is sent on purpose: it is refused (400) before anything is erased.
  { method: "POST", route: "/api/me/delete-account", url: "/api/me/delete-account", body: { confirm: "" }, expect: [401, 400, 400, 400, 400] },
  { method: "POST", route: "/api/orgs/current/bulk-imports", url: "/api/orgs/current/bulk-imports", body: {}, expect: ADMIN_ONLY(400) },
  { method: "GET", route: "/api/orgs/current/bulk-imports", url: "/api/orgs/current/bulk-imports", expect: ADMIN_ONLY(200) },
  { method: "GET", route: "/api/orgs/current/bulk-imports/:id/errors.csv", url: `/api/orgs/current/bulk-imports/${UUID}/errors.csv`, expect: ADMIN_ONLY(404) },
  { method: "POST", route: "/api/courses", url: "/api/courses", body: {}, expect: STAFF(400) },
  { method: "GET", route: "/api/courses", url: "/api/courses", expect: STAFF(200) },
  { method: "GET", route: "/api/courses/:courseId", url: `/api/courses/${UUID}`, expect: STAFF(404) },
  { method: "PATCH", route: "/api/courses/:courseId", url: `/api/courses/${UUID}`, body: { title: "x" }, expect: STAFF(404) },
  { method: "POST", route: "/api/courses/:courseId/publish", url: `/api/courses/${UUID}/publish`, body: {}, expect: STAFF(404) },
  { method: "POST", route: "/api/courses/:courseId/archive", url: `/api/courses/${UUID}/archive`, expect: STAFF(404) },
  { method: "POST", route: "/api/courses/:courseId/modules", url: `/api/courses/${UUID}/modules`, body: { title: "x" }, expect: STAFF(404) },
  { method: "PATCH", route: "/api/courses/:courseId/modules/:moduleId", url: `/api/courses/${UUID}/modules/${UUID}`, body: { title: "x" }, expect: STAFF(404) },
  { method: "POST", route: "/api/courses/:courseId/modules/:moduleId/move", url: `/api/courses/${UUID}/modules/${UUID}/move`, body: { direction: "up" }, expect: STAFF(404) },
  { method: "DELETE", route: "/api/courses/:courseId/modules/:moduleId", url: `/api/courses/${UUID}/modules/${UUID}`, expect: STAFF(404) },
  { method: "POST", route: "/api/courses/:courseId/modules/:moduleId/lessons", url: `/api/courses/${UUID}/modules/${UUID}/lessons`, body: { title: "x" }, expect: STAFF(404) },
  { method: "GET", route: "/api/courses/:courseId/lessons/:lessonId", url: `/api/courses/${UUID}/lessons/${UUID}`, expect: STAFF(404) },
  { method: "PATCH", route: "/api/courses/:courseId/lessons/:lessonId", url: `/api/courses/${UUID}/lessons/${UUID}`, body: { version: 1, title: "x" }, expect: STAFF(404) },
  { method: "POST", route: "/api/courses/:courseId/lessons/:lessonId/move", url: `/api/courses/${UUID}/lessons/${UUID}/move`, body: { direction: "up" }, expect: STAFF(404) },
  { method: "DELETE", route: "/api/courses/:courseId/lessons/:lessonId", url: `/api/courses/${UUID}/lessons/${UUID}`, expect: STAFF(404) },
  { method: "GET", route: "/api/courses/:courseId/lessons/:lessonId/check", url: `/api/courses/${UUID}/lessons/${UUID}/check`, expect: STAFF(404) },
  { method: "POST", route: "/api/courses/:courseId/enrollments", url: `/api/courses/${UUID}/enrollments`, body: { userId: UUID }, expect: ADMIN_ONLY(404) },
  { method: "GET", route: "/api/courses/:courseId/enrollments", url: `/api/courses/${UUID}/enrollments`, expect: ADMIN_ONLY(404) },
  { method: "GET", route: "/api/me/courses", url: "/api/me/courses", expect: [401, 200, 200, 200, 200] },
  { method: "GET", route: "/api/me/courses/:courseId", url: `/api/me/courses/${UUID}`, expect: [401, 404, 404, 404, 404] },
  { method: "GET", route: "/api/me/courses/:courseId/lessons/:lessonId", url: `/api/me/courses/${UUID}/lessons/${UUID}`, expect: [401, 404, 404, 404, 404] },
  { method: "POST", route: "/api/me/courses/:courseId/lessons/:lessonId/complete", url: `/api/me/courses/${UUID}/lessons/${UUID}/complete`, expect: [401, 404, 404, 404, 404] },
  { method: "GET", route: "/api/me/preferences", url: "/api/me/preferences", expect: [401, 200, 200, 200, 200] },
  { method: "POST", route: "/api/me/preferences", url: "/api/me/preferences", body: { theme: "nope" }, expect: [401, 400, 400, 400, 400] },
  { method: "POST", route: "/api/me/preferences/reset", url: "/api/me/preferences/reset", expect: [401, 204, 204, 204, 204] },
  { method: "POST", route: "/api/courses/:courseId/media/sign", url: `/api/courses/${UUID}/media/sign`, body: { kind: "image" }, expect: [401, 403, 403, 404, 404] },
  { method: "POST", route: "/api/courses/:courseId/media/confirm", url: `/api/courses/${UUID}/media/confirm`, body: { publicId: "x" }, expect: [401, 403, 403, 404, 404] },
  { method: "GET", route: "/api/courses/:courseId/media/images", url: `/api/courses/${UUID}/media/images`, expect: [401, 403, 403, 404, 404] },
  { method: "GET", route: "/api/courses/:courseId/cover", url: `/api/courses/${UUID}/cover`, expect: [401, 403, 403, 404, 404] },
  { method: "GET", route: "/api/courses/:courseId/certificate", url: `/api/courses/${UUID}/certificate`, expect: [401, 403, 403, 404, 404] },
  { method: "GET", route: "/api/courses/:courseId/certificate/preview.pdf", url: `/api/courses/${UUID}/certificate/preview.pdf`, expect: [401, 403, 403, 404, 404] },
  { method: "PUT", route: "/api/courses/:courseId/cover", url: `/api/courses/${UUID}/cover`, body: { assetId: null }, expect: [401, 403, 403, 404, 404] },
  { method: "GET", route: "/api/courses/:courseId/media/videos", url: `/api/courses/${UUID}/media/videos`, expect: [401, 403, 403, 404, 404] },
  { method: "PUT", route: "/api/courses/:courseId/certificate/design", url: `/api/courses/${UUID}/certificate/design`, body: { assetId: null }, expect: [401, 403, 403, 404, 404] },
  { method: "GET", route: "/api/courses/:courseId/media/videos", url: `/api/courses/${UUID}/media/videos`, expect: [401, 403, 403, 404, 404] },
  { method: "PUT", route: "/api/courses/:courseId/certificate/enabled", url: `/api/courses/${UUID}/certificate/enabled`, body: { assetId: null }, expect: [401, 403, 403, 404, 404] },
  { method: "GET", route: "/api/courses/:courseId/media/videos", url: `/api/courses/${UUID}/media/videos`, expect: [401, 403, 403, 404, 404] },
  { method: "POST", route: "/api/courses/:courseId/media/:assetId/details", url: `/api/courses/${UUID}/media/${UUID}/details`, body: {}, expect: [401, 403, 403, 404, 404] },
  { method: "GET", route: "/api/courses/:courseId/videos/:assetId/captions.vtt", url: `/api/courses/${UUID}/videos/${UUID}/captions.vtt`, expect: [401, 404, 404, 404, 404] },
  { method: "GET", route: "/api/courses/:courseId/modules/:moduleId/quiz", url: `/api/courses/${UUID}/modules/${UUID}/quiz`, expect: STAFF(404) },
  { method: "PUT", route: "/api/courses/:courseId/modules/:moduleId/quiz", url: `/api/courses/${UUID}/modules/${UUID}/quiz`, body: { title: "x", passMark: 70, questions: [] }, expect: STAFF(404) },
  { method: "POST", route: "/api/courses/:courseId/modules/:moduleId/quiz/publish", url: `/api/courses/${UUID}/modules/${UUID}/quiz/publish`, body: {}, expect: STAFF(404) },
  { method: "POST", route: "/api/courses/:courseId/modules/:moduleId/quiz/unpublish", url: `/api/courses/${UUID}/modules/${UUID}/quiz/unpublish`, body: {}, expect: STAFF(404) },
  { method: "GET", route: "/api/me/courses/:courseId/modules/:moduleId/quiz", url: `/api/me/courses/${UUID}/modules/${UUID}/quiz`, expect: [401, 404, 404, 404, 404] },
  { method: "POST", route: "/api/me/courses/:courseId/modules/:moduleId/quiz/attempts", url: `/api/me/courses/${UUID}/modules/${UUID}/quiz/attempts`, body: {}, expect: [401, 404, 404, 404, 404] },
  { method: "GET", route: "/api/me/courses/:courseId/modules/:moduleId/quiz/attempts/:attemptId", url: `/api/me/courses/${UUID}/modules/${UUID}/quiz/attempts/${UUID}`, expect: [401, 404, 404, 404, 404] },
  { method: "PUT", route: "/api/me/courses/:courseId/modules/:moduleId/quiz/attempts/:attemptId/answers", url: `/api/me/courses/${UUID}/modules/${UUID}/quiz/attempts/${UUID}/answers`, body: { questionId: UUID, answer: "a" }, expect: [401, 404, 404, 404, 404] },
  { method: "POST", route: "/api/me/courses/:courseId/modules/:moduleId/quiz/attempts/:attemptId/submit", url: `/api/me/courses/${UUID}/modules/${UUID}/quiz/attempts/${UUID}/submit`, body: {}, expect: [401, 404, 404, 404, 404] },
  { method: "POST", route: "/api/me/courses/:courseId/modules/:moduleId/quiz/attempts/:attemptId/extend", url: `/api/me/courses/${UUID}/modules/${UUID}/quiz/attempts/${UUID}/extend`, body: {}, expect: [401, 404, 404, 404, 404] },
  { method: "GET", route: "/api/me/certificates", url: "/api/me/certificates", expect: [401, 200, 200, 200, 200] },
  { method: "GET", route: "/api/me/certificates/:id", url: `/api/me/certificates/${UUID}`, expect: [401, 404, 404, 404, 404] },
  { method: "POST", route: "/api/me/certificates/:id/verification", url: `/api/me/certificates/${UUID}/verification`, body: { enabled: true }, expect: [401, 404, 404, 404, 404] },
  { method: "GET", route: "/api/verify/:code", url: `/api/verify/${"A".repeat(32)}`, expect: ALL(404) },
  { method: "GET", route: "/api/public/courses", url: "/api/public/courses", expect: ALL(200) },
  { method: "GET", route: "/api/public/courses/:courseId", url: `/api/public/courses/${UUID}`, expect: ALL(404) },
  { method: "POST", route: "/api/me/courses/:courseId/enroll", url: `/api/me/courses/${UUID}/enroll`, expect: [401, 404, 404, 404, 404] },
  { method: "GET", route: "/api/me/certificates/:id/pdf", url: `/api/me/certificates/${UUID}/pdf`, expect: [401, 404, 404, 404, 404] },
  { method: "POST", route: "/api/courses/:courseId/enrollments/bulk", url: `/api/courses/${UUID}/enrollments/bulk`, body: { userIds: [UUID] }, expect: ADMIN_ONLY(404) },
  { method: "POST", route: "/api/courses/:courseId/enrollments/:userId/withdraw", url: `/api/courses/${UUID}/enrollments/${UUID}/withdraw`, expect: ADMIN_ONLY(404) },
  { method: "GET", route: "/api/courses/:courseId/report", url: `/api/courses/${UUID}/report`, expect: STAFF(404) },
  { method: "GET", route: "/api/courses/:courseId/report.csv", url: `/api/courses/${UUID}/report.csv`, expect: ADMIN_ONLY(404) },
  { method: "GET", route: "/api/orgs/current/reports/courses", url: "/api/orgs/current/reports/courses", expect: ADMIN_ONLY(200) },
];

// Runs everywhere, including CI: every registered route needs a row above.
describe("authorization matrix coverage", () => {
  it("has an entry for every route, and no stale entries", async () => {
    const probe = buildApp();
    const seen = new Set<string>();
    probe.addHook("onRoute", (route) => {
      const methods = Array.isArray(route.method) ? route.method : [route.method];
      for (const m of methods) {
        if (m !== "HEAD" && m !== "OPTIONS") seen.add(`${m} ${route.url}`);
      }
    });
    await probe.ready();
    await probe.close();

    const documented = new Set(ENDPOINTS.map((e) => `${e.method} ${e.route}`));
    expect([...seen].filter((r) => !documented.has(r)).sort()).toEqual([]);
    expect([...documented].filter((r) => !seen.has(r)).sort()).toEqual([]);
  });
});

// Needs the database and the seeded accounts: AUTHZ_MATRIX=1 npm test -- authz-matrix
describe.skipIf(!process.env.AUTHZ_MATRIX)("authorization matrix: every route by every role", () => {
  const apps = {} as Record<Role, ReturnType<typeof buildApp>>;
  const tokens: Partial<Record<Role, string>> = {};
  const userIds: Partial<Record<Role, string>> = {};

  beforeAll(async () => {
    for (const role of ROLES) {
      // One app per role, so rate-limit counters never interfere between roles.
      apps[role] = buildApp();
      await apps[role].ready();
      if (role === "anonymous") continue;
      const user = await db.user.findUnique({ where: { email: EMAIL[role] } });
      if (!user) throw new Error(`${EMAIL[role]} is missing. Run: npm run seed:e2e`);
      userIds[role] = user.id;
      tokens[role] = await createSession(user.id);
    }
  }, 120_000);

  afterAll(async () => {
    for (const role of ROLES) {
      const t = tokens[role];
      if (t) await revokeSession(t);
      await apps[role]?.close();
    }
    await db.$disconnect();
  }, 120_000);

  async function call(role: Role, e: Endpoint, token: string | undefined) {
    const headers: Record<string, string> = {};
    if (e.method !== "GET") headers.origin = env.WEB_ORIGIN;
    if (token) {
      headers.cookie = `sid=${token}`;
      if (e.method !== "GET") headers["x-csrf-token"] = csrfTokenFor(token);
    }
    return apps[role].inject({
      method: e.method,
      url: e.url,
      headers,
      ...(e.body !== undefined ? { payload: e.body } : {}),
    });
  }

  for (const e of ENDPOINTS) {
    ROLES.forEach((role, i) => {
      it(`${e.method} ${e.route} as ${role} -> ${e.expect[i]}`, async () => {
        let token = tokens[role];
        let throwaway: string | undefined;
        if (e.fresh && role !== "anonymous") {
          throwaway = await createSession(userIds[role]!);
          token = throwaway;
        }
        const res = await call(role, e, token);
        if (throwaway) await revokeSession(throwaway);
        expect(res.statusCode).toBe(e.expect[i]);
      }, 60_000);
    });
  }
});
