import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { hydrated } from "./helpers";
import { DEFAULT_PREFS, serializePrefs, type Prefs } from "../src/lib/prefs";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const cookie = (prefs: Partial<Prefs>) => ({
  name: "prefs",
  value: encodeURIComponent(serializePrefs({ ...DEFAULT_PREFS, ...prefs })),
  url: "http://localhost:3000",
});

test("the display settings page is accessible, with grouped options", async ({ page }) => {
  await page.goto("/preferences");
  await expect(page.getByRole("heading", { level: 1, name: "Display settings" })).toBeVisible();
  for (const legend of ["Colour theme", "Text size", "Font", "Line spacing", "Letter spacing", "Reading width", "Motion", "Links"]) {
    await expect(page.getByRole("group", { name: legend, exact: true })).toBeVisible();
  }
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

test("the header links to the display settings from any page", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Display settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Display settings" })).toBeVisible();
});

const THEMES = [
  { theme: "light", bg: "rgb(247, 249, 253)" },
  { theme: "dark", bg: "rgb(5, 3, 7)" },
  { theme: "high-contrast", bg: "rgb(0, 0, 0)" },
] as const;

for (const t of THEMES) {
  test(`the ${t.theme} theme comes from the server and passes the accessibility checks`, async ({ page, context }) => {
    await context.addCookies([cookie({ theme: t.theme })]);
    for (const path of ["/login", "/preferences"]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", t.theme);
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(t.bg);
      const results = await new AxeBuilder({ page }).withTags(tags).analyze();
      expect(results.violations, `${t.theme} on ${path}`).toEqual([]);
    }
  });
}

test.describe("a dark device", () => {
  test.use({ colorScheme: "dark" });

  test("the default theme follows the device", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(5, 3, 7)");
    const results = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(results.violations).toEqual([]);
  });
});

test("settings are in the first HTML the server sends, so nothing flashes", async ({ request }) => {
  const value = encodeURIComponent(serializePrefs({ ...DEFAULT_PREFS, theme: "dark", textScale: 200, fontFamily: "dyslexia" }));
  const html = await (await request.get("/login", { headers: { cookie: `prefs=${value}` } })).text();
  const tag = /<html[^>]*>/.exec(html)![0];
  expect(tag).toContain('data-theme="dark"');
  expect(tag).toContain('data-text-scale="200"');
  expect(tag).toContain('data-font="dyslexia"');
});

test("a tampered cookie falls back to the defaults and injects nothing", async ({ request }) => {
  const evil = encodeURIComponent('theme="><script>alert(1)</script>&textScale=9999');
  const html = await (await request.get("/login", { headers: { cookie: `prefs=${evil}` } })).text();
  const tag = /<html[^>]*>/.exec(html)![0];

  // Always: the settings fall back to the defaults, and no attribute contains anything from the cookie.
  expect(tag).toContain('data-theme="system"');
  expect(tag).toContain('data-text-scale="100"');
  const values = [...tag.matchAll(/="([^"]*)"/g)].map((m) => m[1]);
  for (const v of values) expect(v).not.toMatch(/alert|script|[<>'"]/);

  // Never as markup, in any mode.
  expect(html).not.toContain("<script>alert(1)");

  // In the production build the cookie must not appear in the page at all. (The
  // development server writes a debugging trace of every cookie it reads, escaped
  // and blocked by the CSP, so this stricter check only applies to production.)
  if (process.env.E2E_PROD || process.env.CI) {
    expect(html).not.toContain("alert(1)");
  }
});

for (const path of ["/login", "/register", "/preferences", "/faq"]) {
  test(`${path} does not scroll sideways at 320px with the largest text and spacing`, async ({ page, context }) => {
    await context.addCookies([cookie({ textScale: 200, letterSpacing: "wider", lineSpacing: "loose", fontFamily: "dyslexia" })]);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("choices preview at once, without saving", async ({ page }) => {
  await page.goto("/preferences");
  await hydrated(page);
  await page.getByRole("radio", { name: "Dark" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("radio", { name: "200%" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-text-scale", "200");
  await page.getByRole("checkbox", { name: /thicker underline/ }).check();
  await expect(page.locator("html")).toHaveAttribute("data-underline", "true");
  // The preview never moves focus: it stays on the control that was just used.
  await expect(page.getByRole("checkbox", { name: /thicker underline/ })).toBeFocused();
});

test("settings are saved on this device and can be reset", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "form submissions are only reliable in the production build");
  await page.goto("/preferences");
  await hydrated(page);
  await page.getByRole("radio", { name: "Dark" }).check();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("saved on this device")).toBeVisible({ timeout: 30_000 });

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();

  await hydrated(page);
  await page.getByRole("button", { name: "Reset to defaults" }).click();
  await expect(page.getByText("reset to the defaults")).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
});