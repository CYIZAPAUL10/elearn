import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { newCode } from "../src/modules/certificates/issue";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

describe.skipIf(!process.env.AUTHZ_MATRIX)("public verification limit (real database)", () => {
  const app = buildApp();
  beforeAll(async () => {
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
  });

  it("allows 30 checks a minute from one address and then says to wait", async () => {
    const statuses: number[] = [];
    let blocked: { body: string; retryAfter: unknown } | null = null;
    for (let i = 0; i < 36; i++) {
      const res = await app.inject({ method: "GET", url: `/api/verify/${newCode()}` });
      statuses.push(res.statusCode);
      if (res.statusCode === 429 && !blocked) blocked = { body: res.body, retryAfter: res.headers["retry-after"] };
    }
    expect(statuses).toEqual([...Array(30).fill(404), ...Array(6).fill(429)]);
    expect(blocked!.retryAfter).toBeDefined();
    expect(blocked!.body).not.toMatch(/"name"|"valid"|"course"/);
  });
});