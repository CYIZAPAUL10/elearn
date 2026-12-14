import { expect, test } from "@playwright/test";
import { BIG, THEMES, expectAccessible, expectNoSidewaysScroll, openPage, prefsCookie } from "./ui7";
test.setTimeout(90_000);
const PAGES = ["/dashboard", "/studio", "/admin", "/admin/import", "/catalog", "/account"];
for (const theme of THEMES) {
  test(`admin and studio pages have no accessibility violations in the ${theme} theme`, async ({ page, context }) => {
    test.setTimeout(240_000);
    await context.addCookies([prefsCookie({ theme })]);
    for (const path of PAGES) {
      await openPage(page, path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expectAccessible(page, `${theme} on ${path}`);
    }
  });
}
test("admin and studio pages stay accessible and do not scroll sideways at 320px with the largest text", async ({ page, context }) => {
  test.setTimeout(240_000);
  await context.addCookies([prefsCookie(BIG)]);
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of PAGES) {
    await openPage(page, path);
    await expectNoSidewaysScroll(page, path);
    await expectAccessible(page, `320px, 200% on ${path}`);
  }
});