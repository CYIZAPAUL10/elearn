import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openNewLesson } from "./helpers";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SLOW = { timeout: 30_000 };

test("the outline lists headings and links, and an item moves the cursor there", async ({ page }) => {
  const area = await openNewLesson(page, "outline");
  await area.click();
  await page.keyboard.type("## Intro");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Course timetable");
  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Insert or edit a link" });
  await dialog.getByLabel("Web address").fill("https://example.org");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();

  await page.locator("summary", { hasText: "Outline" }).click();
  await expect(page.getByRole("button", { name: "Heading 2: Intro" })).toBeVisible(SLOW);
  await expect(page.getByRole("button", { name: "Link: Course timetable" })).toBeVisible();

  await page.getByRole("button", { name: "Heading 2: Intro" }).click();
  await expect(area).toBeFocused();
  const inHeading = await page.evaluate(
    () => !!window.getSelection()?.anchorNode?.parentElement?.closest("h2"),
  );
  expect(inHeading).toBe(true);
});

test("the outline says so when it is empty", async ({ page }) => {
  await openNewLesson(page, "outline empty");
  await page.locator("summary", { hasText: "Outline" }).click();
  await expect(page.getByText("Nothing to show yet.")).toBeVisible(SLOW);
});

test("the check runs on the saved lesson, reads out the result, and can jump to the issue", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "saving is only reliable against the production build");
  test.setTimeout(180_000);
  const area = await openNewLesson(page, "check");
  await area.click();
  await page.keyboard.type("Some justified text");
  await page.keyboard.press("Control+Shift+j");

  await page.locator("summary", { hasText: "Accessibility check" }).click();
  await page.getByRole("button", { name: "Check this lesson" }).click();

  await expect(page.getByText(/^Check finished:/).first()).toBeVisible(SLOW);
  const results = page.getByRole("region", { name: /^Check results/ });
  await expect(results).toBeVisible(SLOW);
  await expect(results.getByRole("heading", { level: 3 })).toBeFocused();
  await expect(results.getByText(/justif/i).first()).toBeVisible();
  await expect(page.locator("#editor-status")).toHaveText("Saved");

  await results.getByRole("button", { name: /^Go to item 1 in the lesson/ }).first().click();
  await expect(area).toBeFocused();

  const axe = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(axe.violations).toEqual([]);
});

test("changing the text after a check turns the Go to buttons off", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "saving is only reliable against the production build");
  test.setTimeout(180_000);
  const area = await openNewLesson(page, "stale");
  await area.click();
  await page.keyboard.type("Justified");
  await page.keyboard.press("Control+Shift+j");
  await page.locator("summary", { hasText: "Accessibility check" }).click();
  await page.getByRole("button", { name: "Check this lesson" }).click();
  await expect(page.getByRole("region", { name: /^Check results/ })).toBeVisible(SLOW);

  await area.click();
  await page.keyboard.type(" and more");
  await expect(page.getByText(/The text has changed since this check/)).toBeVisible(SLOW);
  await expect(page.getByRole("button", { name: /^Go to item/ })).toHaveCount(0);
});

test("the panels pass the accessibility checks and do not scroll sideways at 320px", async ({ page }) => {
  const area = await openNewLesson(page, "panels a11y");
  await area.click();
  await page.keyboard.type("## A heading");
  await page.locator("summary", { hasText: "Outline" }).click();
  await page.locator("summary", { hasText: "Accessibility check" }).click();
  const axe = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(axe.violations).toEqual([]);

  await page.setViewportSize({ width: 320, height: 800 });
  await page.waitForLoadState("networkidle");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});