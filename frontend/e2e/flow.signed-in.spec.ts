import { test, expect } from "@playwright/test";

test("sign in with the form, then sign out", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "form submissions are only reliable in the production build");
  const password = process.env.E2E_PASSWORD!;

  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email or username (required)").fill("e2e-learner@example.test");
  await page.getByLabel("Password (required)").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Sign in" }),
  ).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});