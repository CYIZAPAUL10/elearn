import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { hydrated } from "./helpers";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
// Every page makes several calls to a database that is far away, so waits are generous.
const SLOW = { timeout: 30_000 };

test("the studio page is accessible and offers the create form", async ({ page }) => {
  await page.goto("/studio");
  await expect(page.getByRole("heading", { level: 1, name: "Course studio" })).toBeVisible();
  await expect(page.getByLabel("Course title (required)")).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

test("the header leads instructors to the studio", async ({ page }) => {
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "My account" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Course studio" })).toBeVisible();
});

test("an instructor builds a course structure and meets the publish gate", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "form submissions are only reliable in the production build");
  test.setTimeout(300_000);
  const title = `E2E studio ${Date.now()}`;
  const lessonRow = (name: string) =>
    page.getByRole("listitem").filter({ has: page.locator("strong", { hasText: name }) });

  // Create the course
  await page.goto("/studio");
  await hydrated(page);
  await page.getByLabel("Course title (required)").fill(title);
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible(SLOW);
  await expect(page.getByText("Your course was created.")).toBeVisible(SLOW);

  // One module. Its heading only exists on the page that follows the redirect.
  await hydrated(page);
  await page.getByLabel("Title of a new module (required)").fill("First module");
  await page.getByRole("button", { name: "Add module" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "First module" })).toBeVisible(SLOW);

  // Two lessons. Each is confirmed by its own row, never by a notice that
  // may still be on screen from the previous action.
  for (const lesson of ["First lesson", "Second lesson"]) {
    await hydrated(page);
    await page.getByLabel(/Title of a new lesson in/).fill(lesson);
    await page.getByRole("button", { name: "Add lesson" }).click();
    await expect(lessonRow(lesson)).toBeVisible(SLOW);
  }

  // Reorder with the buttons: focus returns to the moved item, and its name says where it is now
  await hydrated(page);
  await page.getByRole("button", { name: /^Move up Second lesson/ }).click();
  await expect(
    page.getByRole("button", { name: /^Move down Second lesson, position 1 of 2/ }),
  ).toBeFocused(SLOW);

  // Delete goes through a confirmation page
  await page.getByRole("link", { name: "Delete lesson Second lesson" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Delete the lesson/ })).toBeVisible(SLOW);
  await hydrated(page);
  await page.getByRole("button", { name: "Delete lesson" }).click();
  await expect(page.getByText("The lesson was deleted.")).toBeVisible(SLOW);
  await expect(page.locator("strong", { hasText: "Second lesson" })).toHaveCount(0);

  // The publish gate: no learning outcome, and an empty lesson
  await hydrated(page);
  await page.getByRole("button", { name: "Check and publish" }).click();
  const blocked = page.getByRole("region", { name: "This course cannot be published yet" });
  await expect(blocked).toBeVisible(SLOW);
  await expect(blocked).toBeFocused(SLOW);
  await expect(blocked.getByText(/no learning outcome/)).toBeVisible();
  await expect(blocked.getByText(/This lesson is empty/)).toBeVisible();

  // Saving the learning outcome removes that problem, and the empty lesson remains
  await page.getByLabel("Learning outcome").fill("Build the structure of a course.");
  await page.getByRole("button", { name: "Save course details" }).click();
  await expect(page.getByText("The course details were saved.")).toBeVisible(SLOW);
  await hydrated(page);
  await page.getByRole("button", { name: "Check and publish" }).click();
  const again = page.getByRole("region", { name: "This course cannot be published yet" });
  await expect(again).toBeVisible(SLOW);
  await expect(again.getByText(/no learning outcome/)).toHaveCount(0);
  await expect(again.getByText(/This lesson is empty/)).toBeVisible();

  // Accessible, and no sideways scrolling at 320 px
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.waitForLoadState("networkidle");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});