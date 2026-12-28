import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { hydrated } from "./helpers";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const DEMO = /^Demo: Reading the web/;

async function openCourse(page: Page) {
  await page.goto("/dashboard");
  const link = page.getByRole("link", { name: DEMO });
  if ((await link.count()) === 0) {
    throw new Error(
      "The demo course is missing for e2e-learner. In the backend folder, with ALLOW_E2E_SEED=1 set, run: npm run seed:demo",
    );
  }
  await link.first().click();
  await expect(page.getByRole("heading", { level: 1, name: DEMO })).toBeVisible();
}

async function openLesson(page: Page, title: string) {
  await openCourse(page);
  await page.getByRole("link", { name: title }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

function headingLevels(page: Page) {
  return page
    .locator("h1, h2, h3, h4, h5, h6")
    .evaluateAll((els) => els.map((e) => Number(e.tagName.slice(1))));
}

async function expectGoodHeadings(page: Page) {
  const levels = await headingLevels(page);
  expect(levels[0]).toBe(1);
  expect(levels.filter((l) => l === 1)).toHaveLength(1);
  levels.forEach((l, i) => {
    if (i > 0) expect(l - levels[i - 1]).toBeLessThanOrEqual(1);
  });
}

test("the dashboard is accessible and welcomes the learner", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: /Welcome, E2E Learner/ })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

for (const path of ["/admin", "/admin/import"]) {
  test(`${path} tells a learner they have no access`, async ({ page }) => {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: "You do not have access to this page" }),
    ).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(results.violations).toEqual([]);
  });
}

test("a learner sees no Admin link", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(
    page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Admin" }),
  ).toHaveCount(0);
});

test("the dashboard lists the course with its progress", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: DEMO }).first()).toBeVisible();
  await expect(page.getByRole("progressbar", { name: /^Demo: Reading the web.* progress$/ })).toBeVisible();
  await expectGoodHeadings(page);
});

test("the course page is accessible and lists the lessons", async ({ page }) => {
  await openCourse(page);
  await expect(page.getByRole("heading", { level: 2, name: "What you will learn" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toBeVisible();
  for (const title of ["Welcome to the course", "Reading a table", "Practice"]) {
    await expect(page.getByRole("link", { name: title }).first()).toBeVisible();
  }
  await expectGoodHeadings(page);
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

test("a lesson page has one H1, a good heading order and no accessibility violations", async ({ page }) => {
  await openLesson(page, "Welcome to the course");
  await expect(page.getByText(/^Lesson 1 of 3/)).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "What you will learn" })).toBeVisible();
  await expect(page.getByRole("list").filter({ hasText: "Move around a page by headings" })).toBeVisible();
  await expectGoodHeadings(page);
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

test("a table lesson has a labelled scrollable region with column headers", async ({ page }) => {
  await openLesson(page, "Reading a table");
  const region = page.getByRole("region", { name: "Table 1" });
  await expect(region).toBeVisible();
  await expect(region.locator('th[scope="col"]')).toHaveCount(3);
  await expectGoodHeadings(page);
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

test("the course contents mark the current lesson, and a module closes and opens with the keyboard", async ({ page }) => {
  await openLesson(page, "Reading a table");
  const contents = page.getByRole("navigation", { name: "Course contents" });
  const current = contents.locator('a[aria-current="page"]');
  await expect(current).toHaveText("Reading a table");
  await expect(current).toBeVisible();

  const summary = contents.locator("details[open] > summary").first();
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(current).toBeHidden();
  await page.keyboard.press("Enter");
  await expect(current).toBeVisible();
});

test("previous and next links lead to the neighbouring lessons", async ({ page }) => {
  await openLesson(page, "Reading a table");
  await expect(page.getByRole("link", { name: "Previous lesson: Welcome to the course" })).toBeVisible();
  await page.getByRole("link", { name: "Next lesson: Practice" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Practice" })).toBeVisible();
  await expect(page.getByText(/^Lesson 3 of 3/)).toBeVisible();
});

test("an unknown or malformed course shows the page not found screen", async ({ page }) => {
  for (const path of ["/courses/11111111-1111-4111-8111-111111111111", "/courses/not-an-id"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  }
});

for (const title of [null, "Welcome to the course", "Reading a table"] as const) {
  const label = title ?? "course page";

  test(`${label} does not scroll sideways at 320px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    if (title) await openLesson(page, title);
    else await openCourse(page);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test(`${label} causes no CSP violations`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => {
      if (/content security policy|refused to/i.test(m.text())) problems.push(m.text());
    });
    if (title) await openLesson(page, title);
    else await openCourse(page);
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });
}

test("Mark lesson as complete saves progress and says so", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "form submissions are only reliable in the production build");
  await openLesson(page, "Welcome to the course");

  const button = page.getByRole("button", { name: "Mark lesson as complete" });
  test.skip(
    (await button.count()) === 0,
    "already completed; run npm run seed:demo again to reset the progress",
  );
  await hydrated(page);
  await button.click();

  // The page makes several database calls, and in development the database is far away.
  await expect(page.getByText("You have completed this lesson.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Lesson marked as complete.")).toBeVisible();
  await expect(button).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("Lesson marked as complete.")).toHaveCount(0);
  await expect(page.getByText("You have completed this lesson.")).toBeVisible();
});

test("a learner cannot use the course studio", async ({ page }) => {
  await page.goto("/studio");
  await expect(
    page.getByRole("heading", { level: 1, name: "You do not have access to this page" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Course studio" }),
  ).toHaveCount(0);
});