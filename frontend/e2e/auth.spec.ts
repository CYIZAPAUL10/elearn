import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { hydrated } from "./helpers";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

// In development, pages compile on demand and the first form submission is slow.
// The production build is the gate, and these timeouts only matter for dev runs.
const SLOW = { timeout: 30_000 };

for (const path of ["/login", "/register"]) {
  test(`${path} has no detectable accessibility violations`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(results.violations).toEqual([]);
  });
}

test("empty sign-in shows a focused error summary linked to the fields", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await hydrated(page);
  await page.getByRole("button", { name: "Sign in" }).click();

  const summary = page.locator("[data-error-summary]");
  await expect(summary).toBeFocused(SLOW);

  await summary.getByRole("link", { name: "Enter your email or username." }).click();
  await expect(page.getByLabel("Email or username")).toBeFocused();

  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

test("empty registration lists every missing field", async ({ page }) => {
  await page.goto("/register");
  await page.waitForLoadState("networkidle");
  await hydrated(page);
  await page.getByRole("button", { name: "Create account" }).click();

  const summary = page.locator("[data-error-summary]");
  await expect(summary).toBeFocused(SLOW);
  await expect(summary.getByRole("link")).toHaveCount(3);
});

test("mismatched passwords are reported on the confirm field", async ({ page }) => {
  await page.goto("/register");
  await page.waitForLoadState("networkidle");
  await hydrated(page);

  await page.getByLabel("Your name (required)").fill("Test Learner");
  await page.getByLabel("Email address").fill("mismatch@example.com");
  await page.getByLabel("Password (required)", { exact: true }).fill("correct-horse-battery-staple-9");
  await page.getByLabel("Confirm password (required)").fill("something-else-entirely-9");
  await page.getByRole("button", { name: "Create account" }).click();

  const summary = page.locator("[data-error-summary]");
  await expect(summary).toBeFocused(SLOW);
  await summary.getByRole("link", { name: /passwords do not match/ }).click();
  await expect(page.getByLabel("Confirm password (required)")).toBeFocused();
});

test("login offers Continue with Google as a link", async ({ page }) => {
  await page.goto("/login");
  const link = page.getByRole("link", { name: "Continue with Google" });
  await expect(link).toHaveAttribute("href", "/api/auth/google/start");
});

test("a Google error on the sign-in page is shown and focused", async ({ page }) => {
  await page.goto("/login?error=google_failed");
  await page.waitForLoadState("networkidle");
  const summary = page.locator("[data-error-summary]");
  await expect(summary).toBeFocused();
  await expect(summary).toContainText("We could not sign you in with Google");
});

test("an unknown error code shows no message", async ({ page }) => {
  await page.goto("/login?error=constructor");
  await expect(page.locator("[data-error-summary]")).toHaveCount(0);
});
