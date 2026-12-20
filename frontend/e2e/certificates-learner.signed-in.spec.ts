import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
test("the certificates list has no detectable violations in every theme", async ({ page }) => {
  await page.goto("/certificates");
  await expect(page.getByRole("heading", { level: 1, name: "Your certificates" })).toBeVisible();
  for (const theme of ["light", "dark", "high-contrast"]) {
    await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
    const results = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(results.violations, `theme: ${theme}`).toEqual([]);
  }
});