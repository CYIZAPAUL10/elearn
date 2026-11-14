import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";
import { DEFAULT_PREFS } from "../src/modules/preferences/preferences";

const emails = { learner: "e2e-learner@example.test", instructor: "e2e-instructor@example.test" };
type Who = keyof typeof emails;
const chosen = { ...DEFAULT_PREFS, theme: "dark", textScale: 150, fontFamily: "dyslexia", underlineLinks: true };

describe.skipIf(!process.env.AUTHZ_MATRIX)("display preferences (real database)", () => {
  const app = buildApp();
  const sessions = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;

  async function call(who: Who, method: "GET" | "POST", url: string, body?: unknown) {
    const token = sessions[who];
    const headers: Record<string, string> = { cookie: `sid=${token}` };
    if (method !== "GET") {
      headers.origin = env.WEB_ORIGIN;
      headers["x-csrf-token"] = csrfTokenFor(token);
    }
    return app.inject({ method, url: `/api${url}`, headers, ...(body !== undefined ? { payload: body as object } : {}) });
  }

  beforeAll(async () => {
    await app.ready();
    for (const who of Object.keys(emails) as Who[]) {
      const u = await db.user.findUnique({ where: { email: emails[who] } });
      if (!u) throw new Error(`${emails[who]} is missing. Run: npm run seed:e2e`);
      ids[who] = u.id;
      sessions[who] = await createSession(u.id);
    }
    await db.displayPreference.deleteMany({ where: { userId: { in: Object.values(ids) } } });
  }, 120_000);

  afterAll(async () => {
    await db.displayPreference.deleteMany({ where: { userId: { in: Object.values(ids) } } });
    for (const who of Object.keys(sessions) as Who[]) await revokeSession(sessions[who]);
    await app.close();
    await db.$disconnect();
  }, 120_000);

  it("a person with no saved settings gets null, in both places", async () => {
    expect((await call("learner", "GET", "/me/preferences")).json().preferences).toBeNull();
    expect((await call("learner", "GET", "/auth/me")).json().preferences).toBeNull();
  }, 60_000);

  it("saves, returns and replaces settings, and /auth/me carries them", async () => {
    const saved = await call("learner", "POST", "/me/preferences", chosen);
    expect(saved.statusCode).toBe(200);
    expect((await call("learner", "GET", "/me/preferences")).json().preferences).toEqual(chosen);
    expect((await call("learner", "GET", "/auth/me")).json().preferences).toEqual(chosen);

    const replaced = { ...chosen, theme: "high-contrast", textScale: 200 };
    expect((await call("learner", "POST", "/me/preferences", replaced)).statusCode).toBe(200);
    expect((await call("learner", "GET", "/me/preferences")).json().preferences).toEqual(replaced);
    expect(await db.displayPreference.count({ where: { userId: ids.learner } })).toBe(1);
  }, 60_000);

  it("refuses invalid values and keeps what was saved", async () => {
    const before = (await call("learner", "GET", "/me/preferences")).json().preferences;
    for (const bad of [{ ...chosen, theme: "neon" }, { ...chosen, textScale: 120 }, { theme: "dark" }, {}]) {
      expect((await call("learner", "POST", "/me/preferences", bad)).statusCode).toBe(400);
    }
    expect((await call("learner", "GET", "/me/preferences")).json().preferences).toEqual(before);
  }, 60_000);

  it("settings belong to one person only", async () => {
    expect((await call("instructor", "GET", "/me/preferences")).json().preferences).toBeNull();
    expect((await call("instructor", "GET", "/auth/me")).json().preferences).toBeNull();
  }, 60_000);

  it("reset removes the saved settings", async () => {
    expect((await call("learner", "POST", "/me/preferences/reset")).statusCode).toBe(204);
    expect((await call("learner", "GET", "/me/preferences")).json().preferences).toBeNull();
    expect((await call("learner", "POST", "/me/preferences/reset")).statusCode).toBe(204);
  }, 60_000);
});