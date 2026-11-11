import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/modules/auth/password";
import { throttleKey } from "../src/modules/auth/throttle.service";

const KNOWN = "e2e-newcomer@example.test";
const UNKNOWN = "nobody-here-throttle@example.test";
const touched = [KNOWN, UNKNOWN];

describe.skipIf(!process.env.AUTHZ_MATRIX)("login throttle (real database)", () => {
  // Random for every run and never printed. The test sets it on the account
  // itself, so it does not depend on any password left over from seeding.
  const password = randomBytes(18).toString("base64url");

  async function attempt(app: ReturnType<typeof buildApp>, identifier: string, pw: string) {
    return app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: env.WEB_ORIGIN },
      payload: { identifier, password: pw },
    });
  }

  async function reset() {
    await db.loginThrottle.deleteMany({ where: { identifier: { in: touched.map(throttleKey) } } });
  }

  beforeAll(async () => {
    if (env.NODE_ENV === "production") {
      throw new Error("Refusing to change passwords when NODE_ENV is production.");
    }
    const user = await db.user.findUnique({ where: { email: KNOWN } });
    if (!user) throw new Error(`${KNOWN} is missing. Run: npm run seed:e2e`);
    await db.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(password), status: "active" },
    });

    await reset();
    const app = buildApp();
    const res = await attempt(app, KNOWN, password);
    await app.close();
    expect(
      res.statusCode,
      "Sign-in failed with a password this test had just set. That points at the sign-in route or the account itself, not at your environment.",
    ).toBe(200);
    await reset();
  }, 60_000);

  afterAll(async () => {
    await reset();
    await db.$disconnect();
  });

  async function lockSequence(identifier: string, correctPassword?: string) {
    await reset();
    const app = buildApp();
    for (let i = 1; i <= 5; i++) {
      const res = await attempt(app, identifier, "wrong-password-123");
      expect(res.statusCode, `wrong attempt ${i}`).toBe(401);
    }
    const locked = await attempt(app, identifier, "wrong-password-123");
    expect(locked.statusCode).toBe(429);
    expect(locked.json().error).toBe("login_locked");
    expect(Number(locked.headers["retry-after"])).toBeGreaterThan(0);

    if (correctPassword) {
      const whileLocked = await attempt(app, identifier, correctPassword);
      expect(whileLocked.statusCode).toBe(429);
    }
    await app.close();
  }

  it("locks a real account after five failures, even for the correct password", async () => {
    await lockSequence(KNOWN, password);
  }, 60_000);

  it("locks an unknown account in exactly the same way", async () => {
    await lockSequence(UNKNOWN);
  }, 60_000);

  it("stores only a hash, never the identifier", async () => {
    const rows = await db.loginThrottle.findMany({
      where: { identifier: { in: touched.map(throttleKey) } },
    });
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.identifier).toHaveLength(64);
      expect(r.identifier).not.toContain("example");
    }
  }, 30_000);

  it("a correct sign-in resets the counter", async () => {
    await reset();
    const app = buildApp();
    for (let i = 1; i <= 4; i++) {
      expect((await attempt(app, KNOWN, "wrong-password-123")).statusCode).toBe(401);
    }
    expect((await attempt(app, KNOWN, password)).statusCode).toBe(200);
    for (let i = 1; i <= 4; i++) {
      expect((await attempt(app, KNOWN, "wrong-password-123")).statusCode, `after reset ${i}`).toBe(401);
    }
    await app.close();
  }, 60_000);
});