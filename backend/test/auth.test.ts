import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { checkPasswordPolicy } from "../src/modules/auth/password";
import { generateToken, hashToken } from "../src/modules/auth/session.service";

describe("password policy", () => {
  it("rejects short passwords", () => {
    expect(checkPasswordPolicy("short")).not.toBeNull();
  });
  it("accepts a 10 character password", () => {
    expect(checkPasswordPolicy("abcdefghij")).toBeNull();
  });
  it("rejects very long passwords", () => {
    expect(checkPasswordPolicy("a".repeat(129))).not.toBeNull();
  });
});

describe("session tokens", () => {
  it("generates unique, hard-to-guess tokens", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(43);
  });
  it("stores a deterministic hash, never the token itself", () => {
    const token = generateToken();
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toContain(token);
    expect(hashToken(token)).toHaveLength(64);
  });
});

describe("auth request guards", () => {
  it("refuses state-changing requests without the site origin", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { identifier: "a", password: "b" },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("refuses requests from another origin", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: "https://evil.example" },
      payload: { identifier: "a", password: "b" },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("returns field errors for an invalid registration", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { origin: env.WEB_ORIGIN },
      payload: { displayName: "", password: "x" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("validation_failed");
    await app.close();
  });

  it("requires sign-in for /me", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "GET", url: "/api/auth/me" });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

  it("accepts logout with no body", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { origin: env.WEB_ORIGIN },
    });
    expect(res.statusCode).toBe(204);
    await app.close();
  });