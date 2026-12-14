import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { DEFAULT_PREFS, serializePrefs, type Prefs } from "../src/lib/prefs";
export const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
export const THEMES = ["light", "dark", "high-contrast"] as const;
// The most demanding display settings a learner can choose.
export const BIG: Partial<Prefs> = { textScale: 200, letterSpacing: "wider", lineSpacing: "loose", fontFamily: "dyslexia" };
export const prefsCookie = (prefs: Partial<Prefs>) => ({
  name: "prefs",
  value: encodeURIComponent(serializePrefs({ ...DEFAULT_PREFS, ...prefs })),
  url: "http://localhost:3000",
});
export async function openPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState("networkidle");
}
export async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect.soft(results.violations, label).toEqual([]);
}
export async function expectNoSidewaysScroll(page: Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(overflow, label).toBeLessThanOrEqual(0);
}