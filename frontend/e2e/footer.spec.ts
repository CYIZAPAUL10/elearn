import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
test("the footer lists its links and has no detectable violations in every theme", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await expect(footer).toBeVisible();
  await expect(footer.getByRole("navigation", { name: "Footer" })).toBeVisible();
  for (const name of [
    "Courses",
    "Display settings",
    "Sign in",
    "Register",
    "Report an accessibility problem",
    "Back to top",
  ]) {
    await expect(footer.getByRole("link", { name })).toBeVisible();
  }
  for (const theme of ["light", "dark", "high-contrast"]) {
    await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
    const results = await new AxeBuilder({ page }).withTags(tags).include("footer").analyze();
    expect(results.violations, `theme: ${theme}`).toEqual([]);
  }
});
test("the footer links can be reached one after another with the keyboard", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await footer.getByRole("link", { name: "Courses" }).focus();
  await page.keyboard.press("Tab");
  await expect(footer.getByRole("link", { name: "Display settings" })).toBeFocused();
});
test("Back to top moves to the main area", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Back to top" }).click();
  await expect(page).toHaveURL(/#main$/);
});