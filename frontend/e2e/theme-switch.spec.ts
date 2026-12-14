import { expect, test } from "@playwright/test";
test.describe("header theme switch", () => {
  test("is a toggle button that changes the theme and remembers it", async ({ page }) => {
    await page.goto("/");
    const button = page.getByRole("button", { name: "Dark mode" });
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await button.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(async () => (await page.context().cookies()).some((c) => c.name === "prefs"))
      .toBe(true);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: "Dark mode" })).toHaveAttribute("aria-pressed", "true");
  });
  test("works from the keyboard", async ({ page }) => {
    await page.goto("/");
    const button = page.getByRole("button", { name: "Dark mode" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.keyboard.press("Space");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
});