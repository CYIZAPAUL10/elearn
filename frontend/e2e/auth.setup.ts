import { test as setup, expect } from "@playwright/test";

const API = "http://localhost:4000/api";
const ORIGIN = "http://localhost:3000";

const accounts = [
  { file: "e2e/.auth/admin.json", email: "e2e-admin@example.test" },
  { file: "e2e/.auth/learner.json", email: "e2e-learner@example.test" },
];

setup("sign in the test accounts and save their sessions", async ({ playwright }) => {
  const password = process.env.E2E_PASSWORD;
  if (!password) throw new Error("Set E2E_PASSWORD (the same value used for npm run seed:e2e).");

  for (const a of accounts) {
    const ctx = await playwright.request.newContext({ extraHTTPHeaders: { origin: ORIGIN } });
    const res = await ctx.post(`${API}/auth/login`, {
      data: { identifier: a.email, password },
    });
    expect(res.ok(), `sign-in for ${a.email} (is the backend running and seeded?)`).toBeTruthy();
    await ctx.storageState({ path: a.file });
    await ctx.dispose();
  }
});