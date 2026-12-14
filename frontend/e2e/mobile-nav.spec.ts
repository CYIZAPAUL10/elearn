import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SLOW = { timeout: 15_000 };
test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 800 } });
  test("the Menu button shows and hides the links, and Escape returns focus", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    await expect(menu).toBeVisible(SLOW);
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav.getByRole("link", { name: "Courses" })).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    for (const name of ["Courses", "Sign in", "Register", "Display settings"]) {
      await expect(nav.getByRole("link", { name })).toBeVisible();
    }
    const results = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(results.violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(nav.getByRole("link", { name: "Courses" })).toBeHidden();
    await expect(menu).toBeFocused();
  });
  test("following a link closes the menu", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    await expect(menu).toBeVisible(SLOW);
    await menu.click();
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Courses" }).click();
    await expect(page).toHaveURL(/\/catalog$/);
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  });
});
test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test("there is no Menu button and the links are always visible", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("button", { name: "Menu", exact: true })).toBeHidden();
    await expect(
      page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Courses" }),
    ).toBeVisible();
  });
});