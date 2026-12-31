import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test("the sign-in page leads to an accessible forgot password page", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Forgot your password?" })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations).toEqual([]);
});

test("the message after sending gets focus", async ({ page }) => {
  await page.goto("/forgot-password?notice=sent");
  await expect(page.getByText("If we found an account", { exact: false })).toBeFocused();
});

test("the link from the email fills in the code", async ({ page }) => {
  await page.goto("/reset-password?code=AB2C-DE3F-GH4J");
  await expect(page.getByRole("heading", { level: 1, name: "Choose a new password" })).toBeVisible();
  await expect(page.getByLabel("Reset code", { exact: false })).toHaveValue("AB2C-DE3F-GH4J");
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations).toEqual([]);
});
