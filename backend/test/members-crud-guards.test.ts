import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
describe("the admin routes for adding, editing and removing people", () => {
  it("need sign-in", async () => {
    const app = buildApp();
    const uuid = "11111111-1111-4111-8111-111111111111";
    const origin = { origin: env.WEB_ORIGIN };
    const calls = [
      { url: "/api/orgs/current/members", payload: {} },
      { url: `/api/orgs/current/members/${uuid}/details`, payload: { displayName: "X" } },
      { url: `/api/orgs/current/members/${uuid}/password`, payload: { password: "x".repeat(12) } },
      { url: `/api/orgs/current/members/${uuid}/delete`, payload: { confirm: "delete this person" } },
      { url: "/api/me/password", payload: { currentPassword: "a", newPassword: "b" } },
    ];
    for (const c of calls) {
      const res = await app.inject({ method: "POST", url: c.url, headers: origin, payload: c.payload });
      expect(res.statusCode, c.url).toBe(401);
    }
    await app.close();
  });
  it("refuse a request from another origin", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/orgs/current/members",
      headers: { origin: "https://evil.example" },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });
});