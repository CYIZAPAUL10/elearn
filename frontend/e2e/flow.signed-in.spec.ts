import { test, expect } from "@playwright/test";
import { hydrated } from "./helpers";

test("sign in with the form, then sign out", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "form submissions are only reliable in the production build");
  const password = process.env.E2E_PASSWORD!;

  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await hydrated(page);
  await page.getByLabel("Email or username (required)").fill("e2e-learner@example.test");
  await page.getByLabel("Password (required)").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();

  const summary = page.locator("[data-error-summary]");
  await Promise.race([
    page.waitForURL(/\/dashboard$/, { timeout: 30_000 }),
    summary.waitFor({ timeout: 30_000 }),
  ]);
  if (await summary.count()) {
    throw new Error(`Sign-in was refused: ${await summary.innerText()} (wait a minute between full runs: sign-in is limited to 10 attempts per minute)`);
  }

  await page.getByRole("button", { name: "My account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
  await expect(
    page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Sign in" }),
  ).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});