import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { requireAccessKey } from "../src/lib/access-key";
const KEY = "test-only-access-key-0123456789abcdef";
function build(key: string | undefined) {
  const app = Fastify();
  requireAccessKey(app, key);
  app.register(async (api) => {
    api.get("/health", async () => ({ status: "ok" }));
    api.get("/health/db", async () => ({ status: "ok" }));
    api.get("/thing", async () => ({ ok: true }));
  }, { prefix: "/api" });
  return app;
}
describe("the website's access key", () => {
  it("lets every request in when no key is set", async () => {
    expect((await build(undefined).inject("/api/thing")).statusCode).toBe(200);
  });
  it("refuses a missing or wrong key, on unknown addresses too", async () => {
    const app = build(KEY);
    expect((await app.inject("/api/thing")).statusCode).toBe(403);
    expect((await app.inject("/api/nothing-here")).statusCode).toBe(403);
    expect((await app.inject("/api/health/db")).statusCode).toBe(403);
    const wrong = await app.inject({ url: "/api/thing", headers: { "x-api-key": `${KEY}x` } });
    expect(wrong.statusCode).toBe(403);
  });
  it("accepts the right key, and keeps the simple health check open", async () => {
    const app = build(KEY);
    expect((await app.inject({ url: "/api/thing", headers: { "x-api-key": KEY } })).statusCode).toBe(200);
    expect((await app.inject("/api/health?x=1")).statusCode).toBe(200);
  });
});