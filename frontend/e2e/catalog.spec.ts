import { expect, test } from "@playwright/test";
test("the course list is public and has a heading", async ({ page }) => {
  await page.goto("/catalog");
  await expect(page.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Courses" })).toBeVisible();
});