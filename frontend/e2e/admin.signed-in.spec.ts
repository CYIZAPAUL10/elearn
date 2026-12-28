import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const path of ["/dashboard", "/admin", "/admin/import"]) {
  test(`${path} has no detectable accessibility violations (admin)`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(results.violations).toEqual([]);
  });

  test(`${path} does not scroll sideways at 320px (admin)`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test(`${path} causes no CSP violations (admin)`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => {
      if (/content security policy|refused to/i.test(m.text())) problems.push(m.text());
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });
}

test("the header shows the Admin link", async ({ page }) => {
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "My account" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Admin" })).toBeVisible();
});

test("a join code can be created and revoked through the forms (CSRF works end to end)", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "form submissions are only reliable in the production build");
  await page.goto("/admin");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Create join code" }).click();

  const created = page.getByText(/Join code created: [A-Z0-9]{4}-[A-Z0-9]{4}/);
  await expect(created).toBeVisible();
  const code = /([A-Z0-9]{4}-[A-Z0-9]{4})/.exec(await created.innerText())![1];

  await page.getByRole("button", { name: `Revoke code ${code}` }).click();
  await expect(page.getByText("The join code was revoked.")).toBeVisible();
});