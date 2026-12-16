import { expect, test } from "@playwright/test";
test("the sign-in password can be shown and hidden", async ({ page }) => {
  await page.goto("/login");
  const field = page.locator("#password");
  const show = page.getByRole("button", { name: "Show password" });
  await expect(show).toBeVisible(); // the button appears once the page's scripts have loaded
  await field.fill("correct horse battery");
  await expect(field).toHaveAttribute("type", "password");
  await show.click();
  await expect(field).toHaveAttribute("type", "text");
  await expect(field).toHaveValue("correct horse battery");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(field).toHaveAttribute("type", "password");
});
test("each password box on the register page has its own button", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("button", { name: "Show password" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Show confirm password" })).toBeVisible();
});