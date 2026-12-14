import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import { hydrated } from "./helpers";

test("the admin page sends signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
});

test("the dashboard sends signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});


test("the import page sends signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/admin/import");
  await expect(page).toHaveURL(/\/login$/);
});

test("the reset code page is accessible", async ({ page }) => {
  await page.goto("/reset-password");
  await expect(
    page.getByRole("heading", { level: 1, name: "Use a password reset code" }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

test("the reset code form reports missing fields", async ({ page }) => {
  await page.goto("/reset-password");
  await page.waitForLoadState("networkidle");
  await hydrated(page);
  await page.getByRole("button", { name: "Change password" }).click();
  const summary = page.locator("[data-error-summary]");
  await expect(summary).toBeFocused();
  await expect(summary.getByRole("link")).toHaveCount(3);
});