import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { newCourse } from "./helpers";
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const THEMES = ["light", "dark", "high-contrast"];
async function setTheme(page: Page, theme: string) {
  await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
}
test("the certificate switch turns off and on again", async ({ page }) => {
  const id = await newCourse(page, "switch");
  await page.goto(`/studio/courses/${id}`);
  await expect(page.getByRole("heading", { name: "Certificate", exact: true })).toBeVisible();
  const off = page.getByRole("button", { name: "Turn certificates off" });
  await expect(off).toBeVisible({ timeout: 30_000 });
  await off.click();
  await expect(page.getByText("Certificates are off.")).toBeVisible();
  const on = page.getByRole("button", { name: "Turn certificates on" });
  await expect(on).toBeVisible();
  await on.click();
  await expect(page.getByText("Certificates are on.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Design the certificate" })).toBeVisible();
});
test("the designer is accessible, follows the keyboard and saves", async ({ page }) => {
  const id = await newCourse(page, "designer");
  await page.goto(`/studio/courses/${id}/certificate`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Certificate design");
  await expect(page.getByText("Layout", { exact: true })).toBeVisible({ timeout: 30_000 });
  // No detectable violations in every theme.
  for (const theme of THEMES) {
    await setTheme(page, theme);
    const results = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(results.violations, `theme: ${theme}`).toEqual([]);
  }
  await setTheme(page, "light");
  // The preview follows the form.
  await page.getByLabel("Title", { exact: true }).fill("Award of excellence");
  await expect(page.locator("#preview-heading")).toHaveText("Award of excellence");
  await page.getByLabel("Teal").check();
  await expect(page.locator('#preview article[data-accent="teal"]')).toBeVisible();
  await page.getByLabel("Left-aligned").check();
  await expect(page.locator('#preview article[data-layout="left"]')).toBeVisible();
  // Adding a signer moves focus to the new name box, removing one sends it back to the add button.
  await page.getByRole("button", { name: "Add a signer" }).click();
  const name = page.getByLabel("Name of signer 1", { exact: true });
  await expect(name).toBeFocused();
  await name.fill("Alex Signer");
  await page.getByLabel("Job title of signer 1 (optional)").fill("Director");
  await expect(page.locator("#preview")).toContainText("Alex Signer");
  await expect(page.locator("#preview")).toContainText("Director");
  const withSigner = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(withSigner.violations).toEqual([]);
  await page.getByRole("button", { name: "Remove signer 1" }).click();
  await expect(page.getByRole("button", { name: "Add a signer" })).toBeFocused();
  // Save, then reload: the design is still there.
  await page.getByRole("button", { name: "Save the design" }).click();
  await expect(page.getByText("The design was saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Award of excellence", { timeout: 30_000 });
  await expect(page.locator('#preview article[data-accent="teal"]')).toBeVisible();
});
test("a problem in the design is announced in a summary", async ({ page }) => {
  const id = await newCourse(page, "problems");
  await page.goto(`/studio/courses/${id}/certificate`);
  await expect(page.getByText("Layout", { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Title", { exact: true }).fill("");
  await page.getByRole("button", { name: "Save the design" }).click();
  const summary = page.getByRole("heading", { name: /There (is|are) \d+ problems?/ });
  await expect(summary).toBeVisible();
  await expect(summary.locator("..")).toBeFocused();
});