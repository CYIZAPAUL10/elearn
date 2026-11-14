import type { Page } from "@playwright/test";

// Waits until React has attached to the form, so a click is never handled
// before the form's action is wired up.
export async function hydrated(page: Page, selector = "main form") {
  await page.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps"));
  }, selector);
}