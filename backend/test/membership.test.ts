import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { generateJoinCode, normalizeJoinCode } from "../src/modules/orgs/joincode";

describe("join codes", () => {
  it("generates codes shaped XXXX-XXXX from the safe alphabet", () => {
    for (let i = 0; i < 50; i++) {
      expect(generateJoinCode()).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    }
  });

  it("generates different codes", () => {
    const codes = new Set(Array.from({ length: 20 }, () => generateJoinCode()));
    expect(codes.size).toBeGreaterThan(1);
  });

  it("normalises lowercase and spaces", () => {
    expect(normalizeJoinCode(" k7qm 4twp ")).toBe("K7QM-4TWP");
  });

  it("keeps an already formatted code unchanged", () => {
    expect(normalizeJoinCode("K7QM-4TWP")).toBe("K7QM-4TWP");
  });

  it("rejects codes of the wrong length", () => {
    expect(normalizeJoinCode("abc")).toBeNull();
    expect(normalizeJoinCode("abcd-efgh-j")).toBeNull();
  });
});

describe("membership guards", () => {
  it("requires sign-in to create a join code", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/orgs/current/join-codes",
      headers: { origin: env.WEB_ORIGIN },
      payload: {},
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("requires sign-in to list join codes", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "GET", url: "/api/orgs/current/join-codes" });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("requires sign-in to revoke a join code", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/orgs/current/join-codes/11111111-1111-4111-8111-111111111111/revoke",
      headers: { origin: env.WEB_ORIGIN },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("requires sign-in to join an organisation", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/me/join-organization",
      headers: { origin: env.WEB_ORIGIN },
      payload: { code: "K7QM-4TWP" },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("refuses joining from another origin", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/me/join-organization",
      headers: { origin: "https://evil.example" },
      payload: { code: "K7QM-4TWP" },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });
});