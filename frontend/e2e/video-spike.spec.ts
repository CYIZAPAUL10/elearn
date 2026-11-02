import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("video spike page has no detectable accessibility violations", async ({ page }) => {
  await page.goto("/spike/video");
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

test("captions and mute toggles expose pressed state and work by keyboard", async ({ page }) => {
  await page.goto("/spike/video");
  const captions = page.getByRole("button", { name: "Captions" });
  await expect(captions).toHaveAttribute("aria-pressed", "true");
  await captions.focus();
  await page.keyboard.press("Enter");
  await expect(captions).toHaveAttribute("aria-pressed", "false");

  const mute = page.getByRole("button", { name: "Mute" });
  await mute.focus();
  await page.keyboard.press("Space");
  await expect(mute).toHaveAttribute("aria-pressed", "true");
});

test("manual complete button announces completion", async ({ page }) => {
  await page.goto("/spike/video");
  await page.getByRole("button", { name: "Mark lesson as complete" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Lesson marked as complete." })).toBeVisible();
});