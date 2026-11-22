import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openNewLesson } from "./helpers";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SLOW = { timeout: 30_000 };

test("Ctrl+H opens the panel with Find focused, Enter steps through matches and wraps, Esc returns", async ({ page }) => {
  const area = await openNewLesson(page, "find steps");
  await area.click();
  await page.keyboard.type("apple banana apple");
  await page.keyboard.press("Control+h");
  const find = page.getByLabel("Find", { exact: true });
  await expect(find).toBeFocused(SLOW);

  const status = page.locator("[data-find-panel] [role=status]");
  await find.fill("apple");
  await page.keyboard.press("Enter");
  await expect(status).toHaveText(/^Match 1 of 2/);
  await expect(area.locator(".find-current")).toHaveText("apple");
  await page.keyboard.press("Enter");
  await expect(status).toHaveText(/^Match 2 of 2/);
  await page.keyboard.press("Enter");
  await expect(status).toHaveText(/^Match 1 of 2/);
  await page.keyboard.press("Shift+Enter");
  await expect(status).toHaveText(/^Match 2 of 2/);

  await page.keyboard.press("Escape");
  await expect(area).toBeFocused();
});

test("Match case and no matches are reported", async ({ page }) => {
  const area = await openNewLesson(page, "find case");
  await area.click();
  await page.keyboard.type("Apple apple");
  await page.keyboard.press("Control+h");
  const status = page.locator("[data-find-panel] [role=status]");
  await page.getByLabel("Find", { exact: true }).fill("apple");
  await page.getByLabel("Match case").check();
  await page.getByRole("button", { name: "Find next" }).click();
  await expect(status).toHaveText(/^Match 1 of 1/);
  await page.getByLabel("Find", { exact: true }).fill("zebra");
  await page.getByRole("button", { name: "Find next" }).click();
  await expect(status).toHaveText("No matches.");
});

test("Replace replaces the current match, and Replace all is one Undo step", async ({ page }) => {
  const area = await openNewLesson(page, "find replace");
  await area.click();
  await page.keyboard.type("cat cat dog");
  await page.keyboard.press("Control+h");
  const status = page.locator("[data-find-panel] [role=status]");
  await page.getByLabel("Find", { exact: true }).fill("cat");
  await page.getByLabel("Replace with").fill("bird");

  await page.getByRole("button", { name: "Replace", exact: true }).click(); // selects the first match
  await expect(status).toHaveText(/^Match 1 of 2/);
  await page.getByRole("button", { name: "Replace", exact: true }).click(); // replaces it
  await expect(status).toHaveText(/^Replaced\. 1 left/);
  await expect(area).toContainText("bird cat dog");

  await page.waitForTimeout(800); // so the typing and the replacement are separate Undo steps
  await page.getByRole("button", { name: "Replace all" }).click();
  await expect(status).toHaveText("Replaced 1 match.");
  await expect(area).toContainText("bird bird dog");

  await area.click();
  await page.keyboard.press("Control+z");
  await expect(area).toContainText("bird cat dog");
});

test("the panel passes the accessibility checks and does not scroll sideways at 320px", async ({ page }) => {
  const area = await openNewLesson(page, "find a11y");
  await area.click();
  await page.keyboard.type("text to find");
  await page.keyboard.press("Control+h");
  await expect(page.getByLabel("Find", { exact: true })).toBeFocused(SLOW);
  const axe = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(axe.violations).toEqual([]);

  await page.setViewportSize({ width: 320, height: 800 });
  await page.waitForLoadState("networkidle");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});