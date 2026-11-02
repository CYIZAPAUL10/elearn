import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("spike page has no detectable accessibility violations", async ({ page }) => {
  await page.goto("/spike/editor");
  await expect(page.locator('[contenteditable="true"]')).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

test("Alt+F10 jumps to the ribbon and Esc returns to the editor", async ({ page }) => {
  await page.goto("/spike/editor");
  const editor = page.locator('[contenteditable="true"]');
  await editor.click();
  await page.keyboard.press("Alt+F10");
  await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
});

test("toggle buttons expose pressed state", async ({ page }) => {
  await page.goto("/spike/editor");
  const bold = page.getByRole("button", { name: "Bold" });
  await expect(bold).toHaveAttribute("aria-pressed", "false");
  await page.locator('[contenteditable="true"]').click();
  await page.keyboard.press("Control+b");
  await expect(bold).toHaveAttribute("aria-pressed", "true");
});