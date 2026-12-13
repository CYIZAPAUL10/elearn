import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";

describe.skipIf(!process.env.AUTHZ_MATRIX)("response headers and error leakage", () => {
  const app = buildApp();
  beforeAll(async () => {
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
  });

  it("never lets an API answer be cached", async () => {
    for (const url of ["/api/me/courses", "/api/does-not-exist"]) {
      const res = await app.inject({ method: "GET", url });
      expect(res.headers["cache-control"], url).toBe("no-store");
    }
  });

  it("grants no cross-origin permission to other sites", async () => {
    const get = await app.inject({
      method: "GET",
      url: "/api/me/courses",
      headers: { origin: "https://evil.example" },
    });
    expect(get.headers["access-control-allow-origin"]).toBeUndefined();
    const preflight = await app.inject({
      method: "OPTIONS",
      url: "/api/me/display-name",
      headers: { origin: "https://evil.example", "access-control-request-method": "POST" },
    });
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("refuses a post from a foreign origin", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/me/display-name",
      headers: { origin: "https://evil.example" },
      payload: { displayName: "x" },
    });
    expect(res.statusCode).toBe(403);
    expect((res.json() as { error: string }).error).toBe("bad_origin");
  });

  it("shows no internals when the input is broken or the route is unknown", async () => {
    const broken = await app.inject({
      method: "POST",
      url: "/api/me/display-name",
      headers: { origin: env.WEB_ORIGIN, "content-type": "application/json" },
      payload: "{not json",
    });
    expect(broken.statusCode).toBe(400);
    const missing = await app.inject({ method: "GET", url: "/api/does-not-exist" });
    expect(missing.statusCode).toBe(404);
    for (const body of [broken.body, missing.body]) {
      expect(body).not.toMatch(/node_modules|\.ts:\d+|stack|[A-Za-z]:\\/i);
    }
  });

  it("does not announce the server software", async () => {
    const res = await app.inject({ method: "GET", url: "/api/does-not-exist" });
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
   it("answers an invitation link without failing", async () => {
    const res = await app.inject({ method: "GET", url: "/api/invitations/SECRETTOKEN123" });
    expect(res.statusCode).toBeLessThan(500);
  }); 
});