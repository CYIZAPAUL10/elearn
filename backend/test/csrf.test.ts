import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor, isValidCsrfToken } from "../src/lib/csrf";

describe("CSRF tokens", () => {
  it("are deterministic and bound to the session", () => {
    expect(csrfTokenFor("session-a")).toBe(csrfTokenFor("session-a"));
    expect(csrfTokenFor("session-a")).not.toBe(csrfTokenFor("session-b"));
  });

  it("are base64url encoded 32 byte values", () => {
    expect(csrfTokenFor("session-a")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("accept only the right token for the right session", () => {
    const token = csrfTokenFor("session-a");
    expect(isValidCsrfToken("session-a", token)).toBe(true);
    expect(isValidCsrfToken("session-b", token)).toBe(false);
    expect(isValidCsrfToken("session-a", "wrong")).toBe(false);
    expect(isValidCsrfToken("session-a", undefined)).toBe(false);
    expect(isValidCsrfToken("session-a", ["a", "b"])).toBe(false);
    expect(isValidCsrfToken("session-a", token + "x")).toBe(false);
  });
});

describe("CSRF guard", () => {
  const withSession = { origin: env.WEB_ORIGIN, cookie: "sid=some-session" };

  it("refuses a request with a session but no token", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "POST", url: "/api/auth/logout", headers: withSession });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("csrf_failed");
    await app.close();
  });

  it("refuses a request with a wrong token", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { ...withSession, "x-csrf-token": "not-the-token" },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("csrf_failed");
    await app.close();
  });

  it("refuses another origin even with a valid token", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: {
        origin: "https://evil.example",
        cookie: "sid=some-session",
        "x-csrf-token": csrfTokenFor("some-session"),
      },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("bad_origin");
    await app.close();
  });

  it("refuses forged PUT and DELETE requests from another origin", async () => {
    const app = buildApp();
    for (const method of ["PUT", "DELETE"] as const) {
      const res = await app.inject({
        method,
        url: "/api/auth/logout",
        headers: { origin: "https://evil.example", cookie: "sid=some-session" },
      });
      expect(res.statusCode, method).toBe(403);
      expect(res.json().error, method).toBe("bad_origin");
    }
    await app.close();
  });

  it("refuses a request with no Origin header", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie: "sid=some-session", "x-csrf-token": csrfTokenFor("some-session") },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("bad_origin");
    await app.close();
  });

  it("sends a permissions policy header", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.headers["permissions-policy"]).toContain("camera=()");
    await app.close();
  });
});