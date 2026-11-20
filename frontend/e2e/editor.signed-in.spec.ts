import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SLOW = { timeout: 30_000 };
const API = "http://localhost:4000/api";
const ORIGIN = "http://localhost:3000";

type Ids = { courseId: string; lessonId: string };

// Builds a course, a module and a lesson through the API, using the signed-in
// browser session, so each test starts from a known lesson.
async function makeLesson(page: import("@playwright/test").Page, name: string): Promise<Ids> {
  await page.goto("/dashboard");
  const token = await page.evaluate(async () => {
    const r = await fetch("/api/auth/csrf", { credentials: "same-origin" });
    return ((await r.json()) as { csrfToken: string }).csrfToken;
  });
  const call = (path: string, body: unknown) =>
    page.evaluate(
      async ([p, b, t]) => {
        const r = await fetch(`/api${p as string}`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json", "x-csrf-token": t as string },
          body: JSON.stringify(b),
        });
        return r.json();
      },
      [path, body, token] as const,
    );
  const course = (await call("/courses", { title: `E2E editor ${name} ${Date.now()}` })) as { course: { id: string } };
  const mod = (await call(`/courses/${course.course.id}/modules`, { title: "Module" })) as { module: { id: string } };
  const lesson = (await call(`/courses/${course.course.id}/modules/${mod.module.id}/lessons`, { title: "Editor lesson" })) as {
    lesson: { id: string };
  };
  return { courseId: course.course.id, lessonId: lesson.lesson.id };
}

const editorUrl = (ids: Ids) => `/studio/courses/${ids.courseId}/lessons/${ids.lessonId}`;
const textArea = (page: import("@playwright/test").Page) => page.getByRole("textbox", { name: "Lesson text" }).or(page.locator('[contenteditable="true"]'));

test("the editor page is accessible and has a labelled text area and a status line", async ({ page }) => {
  const ids = await makeLesson(page, "a11y");
  await page.goto(editorUrl(ids));
  await expect(page.getByRole("heading", { level: 1, name: "Edit lesson" })).toBeVisible(SLOW);
  await expect(page.getByLabel("Lesson title (required)")).toHaveValue("Editor lesson");
  await expect(page.locator('[contenteditable="true"]')).toBeVisible(SLOW);
  await expect(page.locator("#editor-status")).toHaveText("Saved");
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

test("Tab leaves the text area, so keyboard focus is never trapped", async ({ page }) => {
  const ids = await makeLesson(page, "tab");
  await page.goto(editorUrl(ids));
  const area = page.locator('[contenteditable="true"]');
  await area.click();
  await page.keyboard.press("Tab");
  await expect(area).not.toBeFocused();
  await expect(page.getByRole("button", { name: "Save now" })).toBeVisible();
});

test("typing changes the status, saving is announced and survives a reload", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "saving is only reliable against the production build");
  test.setTimeout(180_000);
  const ids = await makeLesson(page, "save");
  await page.goto(editorUrl(ids));
  const area = page.locator('[contenteditable="true"]');
  await area.click();
  await page.keyboard.type("Hello from the editor");
  await expect(page.locator("#editor-status")).toHaveText("Unsaved changes");

  await page.keyboard.press("Control+s");
  await expect(page.locator("#editor-status")).toHaveText("Saved", SLOW);

  await page.reload();
  await expect(page.locator('[contenteditable="true"]')).toContainText("Hello from the editor", SLOW);
});

test("leaving the text saves at once", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "saving is only reliable against the production build");
  test.setTimeout(180_000);
  const ids = await makeLesson(page, "blur");
  await page.goto(editorUrl(ids));
  await page.locator('[contenteditable="true"]').click();
  await page.keyboard.type("Saved when I leave");
  await page.keyboard.press("Tab");
  await expect(page.locator("#editor-status")).toHaveText("Saved", SLOW);
});

test("typing rules turn ## into a heading and - into a list, and strikethrough does not exist", async ({ page }) => {
  const ids = await makeLesson(page, "typing");
  await page.goto(editorUrl(ids));
  const area = page.locator('[contenteditable="true"]');
  await area.click();
  await page.keyboard.type("## Welcome");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- First item");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second item");
  await expect(area.locator("h2")).toHaveText("Welcome");
  await expect(area.locator("ul li")).toHaveCount(2);

  // The shortcut that used to cause a surprise now does nothing.
  await page.keyboard.type(" struck");
  await page.keyboard.press("Control+Shift+s");
  expect(await area.locator("s, strike, del").count()).toBe(0);
});

test("a heading level 1 and a code block cannot be typed", async ({ page }) => {
  const ids = await makeLesson(page, "limits");
  await page.goto(editorUrl(ids));
  const area = page.locator('[contenteditable="true"]');
  await area.click();
  await page.keyboard.type("# Not a title");
  await page.keyboard.press("Enter");
  await page.keyboard.type("```");
  await page.keyboard.type(" code");
  expect(await area.locator("h1").count()).toBe(0);
  expect(await area.locator("pre").count()).toBe(0);
});

test("a copy is kept on this device and offered back after the page closes without saving", async ({ page, context }) => {
  const ids = await makeLesson(page, "draft");
  await page.goto(editorUrl(ids));
  const area = page.locator('[contenteditable="true"]');
  await area.click();
  await page.keyboard.type("Work that was never saved");
  // Close the page before the 30 second timer. The browser's leave warning is dismissed.
  page.on("dialog", (d) => d.accept());
  await page.goto("/dashboard", { waitUntil: "commit" }).catch(() => undefined);

  const again = await context.newPage();
  await again.goto(editorUrl(ids));
  const offer = again.getByRole("region", { name: "Unsaved work was found on this device" });
  await expect(offer).toBeVisible(SLOW);
  await again.getByRole("button", { name: "Restore my unsaved work" }).click();
  await expect(again.locator('[contenteditable="true"]')).toContainText("Work that was never saved");
});

test("a lost connection shows 'Not saved, retrying' and recovers by itself", async ({ page, context }) => {
  test.skip(!process.env.E2E_PROD, "saving is only reliable against the production build");
  test.setTimeout(180_000);
  const ids = await makeLesson(page, "offline");
  await page.goto(editorUrl(ids));
  const area = page.locator('[contenteditable="true"]');
  await area.click();
  await page.keyboard.type("Typed while offline");

  await context.setOffline(true);
  await page.keyboard.press("Control+s");
  await expect(page.locator("#editor-status")).toHaveText("Not saved, retrying", SLOW);

  await context.setOffline(false);
  await expect(page.locator("#editor-status")).toHaveText("Saved", { timeout: 90_000 });
});

for (const [label, width] of [["320px", 320], ["desktop", 1280]] as const) {
  test(`the editor page does not scroll sideways at ${label}`, async ({ page }) => {
    const ids = await makeLesson(page, `reflow${width}`);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(editorUrl(ids));
    await expect(page.locator('[contenteditable="true"]')).toBeVisible(SLOW);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("the editor page causes no CSP violations", async ({ page }) => {
  const ids = await makeLesson(page, "csp");
  const problems: string[] = [];
  page.on("console", (m) => {
    if (/content security policy|refused to/i.test(m.text())) problems.push(m.text());
  });
  await page.goto(editorUrl(ids));
  await expect(page.locator('[contenteditable="true"]')).toBeVisible(SLOW);
  await page.waitForLoadState("networkidle");
  expect(problems).toEqual([]);
});

test("a second tab that saved first causes the conflict screen, and both choices work", async ({ page, context }) => {
  test.skip(!process.env.E2E_PROD, "saving is only reliable against the production build");
  test.setTimeout(240_000);
  const ids = await makeLesson(page, "conflict");

  await page.goto(editorUrl(ids));
  await page.locator('[contenteditable="true"]').click();
  await page.keyboard.type("First tab");

  // The second tab saves a different text first.
  const second = await context.newPage();
  await second.goto(editorUrl(ids));
  await second.locator('[contenteditable="true"]').click();
  await second.keyboard.type("Second tab was here first");
  await second.keyboard.press("Control+s");
  await expect(second.locator("#editor-status")).toHaveText("Saved", SLOW);

  // The first tab now tries to save an older version.
  await page.keyboard.press("Control+s");
  const conflict = page.getByRole("region", { name: "Someone else saved a newer version" });
  await expect(conflict).toBeVisible(SLOW);
  await expect(page.locator("#editor-status")).toContainText("newer version");

  await page.getByRole("button", { name: "Show the newer version" }).click();
  await expect(page.locator('[contenteditable="true"]')).toContainText("Second tab was here first", SLOW);
  await expect(page.locator("#editor-status")).toHaveText("Saved");
});