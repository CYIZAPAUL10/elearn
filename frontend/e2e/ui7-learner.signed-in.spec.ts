import { expect, test, type Page } from "@playwright/test";
import { hydrated } from "./helpers";
import { BIG, THEMES, expectAccessible, expectNoSidewaysScroll, openPage, prefsCookie } from "./ui7";
test.setTimeout(90_000);
const DEMO = /^Demo: Reading the web/;
const STATIC_PAGES = ["/dashboard", "/catalog", "/certificates", "/account", "/preferences"];
// The demo course page and its first lesson, found through the dashboard.
async function demoPages(page: Page): Promise<string[]> {
  await page.goto("/dashboard");
  const link = page.getByRole("link", { name: DEMO }).first();
  if ((await link.count()) === 0) {
    throw new Error("The demo course is missing for e2e-learner. In the backend folder, with ALLOW_E2E_SEED=1 set, run: npm run seed:demo");
  }
  const course = new URL(await link.evaluate((a) => (a as HTMLAnchorElement).href)).pathname;
  await page.goto(course);
  const lesson = await page.getByRole("link", { name: "Welcome to the course" }).first().getAttribute("href");
  return [...STATIC_PAGES, course, lesson!];
}
for (const theme of THEMES) {
  test(`learner pages have no accessibility violations in the ${theme} theme`, async ({ page, context }) => {
    test.setTimeout(240_000);
    await context.addCookies([prefsCookie({ theme })]);
    for (const path of await demoPages(page)) {
      await openPage(page, path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expectAccessible(page, `${theme} on ${path}`);
    }
  });
}
test("learner pages stay accessible and do not scroll sideways at 320px with the largest text", async ({ page, context }) => {
  test.setTimeout(240_000);
  await context.addCookies([prefsCookie(BIG)]);
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of await demoPages(page)) {
    await openPage(page, path);
    await expectNoSidewaysScroll(page, path);
    await expectAccessible(page, `320px, 200% on ${path}`);
  }
});
test("the skip link works on a signed-in page", async ({ page }) => {
  await openPage(page, "/dashboard");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});
test("the account menu opens with Enter and closes with Escape, returning focus", async ({ page }) => {
  await openPage(page, "/dashboard");
  await hydrated(page, "header button");
  const button = page.getByRole("button", { name: "My account" });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expectAccessible(page, "account menu open");
  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();
});
test("on a phone the signed-in links are behind the Menu button", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openPage(page, "/dashboard");
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await expect(menu).toBeVisible({ timeout: 15_000 });
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link", { name: "Dashboard" })).toBeHidden();
  await menu.click();
  await expect(nav.getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Courses" })).toBeVisible();
  await expectAccessible(page, "mobile menu open, signed in");
});