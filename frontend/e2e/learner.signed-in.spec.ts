import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test("the dashboard is accessible and welcomes the learner", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: /Welcome, E2E Learner/ })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

for (const path of ["/admin", "/admin/import"]) {
  test(`${path} tells a learner they have no access`, async ({ page }) => {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: "You do not have access to this page" }),
    ).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(results.violations).toEqual([]);
  });
}

test("a learner sees no Admin link", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(
    page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Admin" }),
  ).toHaveCount(0);
});