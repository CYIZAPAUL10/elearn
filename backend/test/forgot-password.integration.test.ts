import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => [] as Array<{ to: string; text: string }>);
vi.mock("../src/lib/email", () => ({
  sendEmail: async (m: { to: string; text: string }) => void sent.push(m),
}));

import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { db } from "../src/lib/db";
import { sendPasswordReset } from "../src/modules/auth/forgot.service";
import { hashPassword } from "../src/modules/auth/password";
import { createSession } from "../src/modules/auth/session.service";

const tag = randomBytes(4).toString("hex");
const EMAIL = `forgot-${tag}@example.test`;
const USERNAME = `forgot-${tag}`;
const GOOGLE = `forgot-google-${tag}@example.test`;
const OFF = `forgot-off-${tag}@example.test`;
const NO_EMAIL = `forgot-none-${tag}`;
const fresh = () => randomBytes(18).toString("base64url");

describe.skipIf(!process.env.AUTHZ_MATRIX)("forgot password (real database)", () => {
  let userId = "";
  const ids: string[] = [];

  beforeAll(async () => {
    if (env.NODE_ENV === "production") throw new Error("Refusing to run in production.");
    const passwordHash = await hashPassword(fresh());
    const make = async (data: object) => {
      const u = await db.user.create({ data: { displayName: "Forgot Test", passwordHash, ...data } });
      ids.push(u.id);
      return u.id;
    };
    userId = await make({ email: EMAIL, username: USERNAME, mustChangePassword: true });
    await make({ email: GOOGLE, passwordHash: null });
    await make({ email: OFF, status: "disabled" });
    await make({ username: NO_EMAIL });
  }, 60_000);

  beforeEach(async () => {
    sent.length = 0;
    await db.auditLog.deleteMany({ where: { entityId: { in: ids } } });
  });

  afterAll(async () => {
    await db.auditLog.deleteMany({ where: { entityId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  const codeIn = (text: string) => /code=([A-Z0-9-]{14})/.exec(text)![1]!;

  async function post(url: string, payload: object) {
    const app = buildApp({ logLevel: "silent" });
    const res = await app.inject({ method: "POST", url, headers: { origin: env.WEB_ORIGIN }, payload });
    await app.close();
    return res;
  }

  it("answers the same for real and unknown accounts", async () => {
    const real = await post("/api/auth/forgot-password", { identifier: EMAIL });
    const unknown = await post("/api/auth/forgot-password", { identifier: `x-${EMAIL}` });
    expect([real.statusCode, real.body]).toEqual([unknown.statusCode, unknown.body]);
    expect(real.statusCode).toBe(202);
    await vi.waitFor(() => expect(sent).toHaveLength(1), 10_000);
    expect(sent[0]!.to).toBe(EMAIL);
  }, 60_000);

  it("sends nothing to disabled accounts, unknown people or accounts without an email", async () => {
    for (const who of [OFF, NO_EMAIL, `x-${EMAIL}`]) await sendPasswordReset(who);
    expect(sent).toHaveLength(0);
  }, 60_000);

  it("points Google accounts to Google and makes no code", async () => {
    await sendPasswordReset(GOOGLE);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).not.toContain("code=");
    expect(await db.passwordResetCode.count({ where: { user: { email: GOOGLE } } })).toBe(0);
  }, 60_000);

  it("stops after three emails in an hour", async () => {
    for (let i = 0; i < 5; i++) await sendPasswordReset(EMAIL);
    expect(sent).toHaveLength(3);
  }, 60_000);

  it("changes the password once, ends sessions and cancels other codes", async () => {
    await sendPasswordReset(EMAIL);
    await sendPasswordReset(USERNAME);
    const [first, second] = sent.map((m) => codeIn(m.text));
    await createSession(userId, "test");
    const password = fresh();
    const reset = (code: string, pw = password) =>
      post("/api/auth/reset-password", { identifier: EMAIL, code, password: pw });

    expect((await reset(second!)).statusCode).toBe(200);
    expect((await reset(second!, fresh())).statusCode).toBe(400);
    expect((await reset(first!, fresh())).statusCode).toBe(400);

    const login = await post("/api/auth/login", { identifier: EMAIL, password });
    expect(login.statusCode).toBe(200);
    expect(login.json().user.mustChangePassword).toBe(false);
    // Only the session from this sign-in is left.
    expect(await db.session.count({ where: { userId, revokedAt: null } })).toBe(1);
  }, 60_000);
});
