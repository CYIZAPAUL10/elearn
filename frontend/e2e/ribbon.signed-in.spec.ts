import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SLOW = { timeout: 30_000 };

async function openNewLesson(page: Page, name: string) {
  await page.goto("/dashboard");
  const token = await page.evaluate(async () => {
    const r = await fetch("/api/auth/csrf", { credentials: "same-origin" });
    return ((await r.json()) as { csrfToken: string }).csrfToken;
  });
  const post = (path: string, body: unknown) =>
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
  const c = (await post("/courses", { title: `E2E editor ribbon ${name} ${Date.now()}` })) as { course: { id: string } };
  const m = (await post(`/courses/${c.course.id}/modules`, { title: "Module" })) as { module: { id: string } };
  const l = (await post(`/courses/${c.course.id}/modules/${m.module.id}/lessons`, { title: "Ribbon lesson" })) as {
    lesson: { id: string };
  };
  await page.goto(`/studio/courses/${c.course.id}/lessons/${l.lesson.id}`);
  await expect(page.locator('[contenteditable="true"]')).toBeVisible(SLOW);
  return page.locator('[contenteditable="true"]');
}

test("the ribbon is a labelled toolbar with named groups, and passes the accessibility checks", async ({ page }) => {
  await openNewLesson(page, "a11y");
  const toolbar = page.getByRole("toolbar", { name: "Formatting" });
  await expect(toolbar).toBeVisible();
  for (const g of ["Clipboard", "Styles", "Text", "Paragraph", "Insert"]) {
    await expect(toolbar.getByRole("group", { name: g })).toBeVisible();
  }
  await expect(page.getByLabel("Text size")).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);
});

test("buttons show their pressed state and name their shortcut", async ({ page }) => {
  const area = await openNewLesson(page, "pressed");
  await area.click();
  const bold = page.getByRole("button", { name: /^Bold \(Ctrl\+B\)/ });
  await expect(bold).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Control+b");
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.type("strong");
  await expect(area.locator("strong")).toHaveText("strong");
});

test("Alt+F10 goes to the ribbon and Esc returns to the text", async ({ page }) => {
  const area = await openNewLesson(page, "keys");
  await area.click();
  await page.keyboard.press("Alt+F10");
  await expect(page.getByRole("toolbar", { name: "Formatting" }).locator("button:focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(area).toBeFocused();
});

test("a ribbon button changes the text, and Clear formatting removes it", async ({ page }) => {
  const area = await openNewLesson(page, "buttons");
  await area.click();
  await page.keyboard.type("Title text");
  await page.getByRole("button", { name: /^Heading 2/ }).click();
  await expect(area.locator("h2")).toHaveText("Title text");
  await expect(area).toBeFocused();

  await page.getByRole("button", { name: /^Normal paragraph/ }).click();
  await area.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+b");
  await expect(area.locator("strong")).toHaveCount(1);
  await page.keyboard.press("Control+Space");
  await expect(area.locator("strong")).toHaveCount(0);
});

test("alignment and text size use attributes, not inline styles", async ({ page }) => {
  const area = await openNewLesson(page, "align");
  await area.click();
  await page.keyboard.type("Centred and larger");
  await page.keyboard.press("Control+Shift+e");
  await expect(area.locator('p[data-align="center"]')).toHaveCount(1);
  await page.getByLabel("Text size").selectOption("24");
  await expect(area.locator('p[data-font-size="24"]')).toHaveCount(1);
  expect(await area.locator("[style]").count()).toBe(0);
});

test("lists and tables never trap Tab", async ({ page }) => {
  const area = await openNewLesson(page, "tab");
  await area.click();
  await page.keyboard.type("- one");
  await page.keyboard.press("Tab");
  await expect(area).not.toBeFocused();

  await area.click();
  await page.getByRole("button", { name: /^Insert table/ }).click();
  const dialog = page.getByRole("dialog", { name: "Insert a table" });
  await dialog.getByLabel("Number of columns").fill("2");
  await dialog.getByLabel("Number of rows").fill("5");
  await dialog.getByRole("button", { name: "Insert table" }).click();
  await expect(area.locator("tr")).toHaveCount(5);
  await expect(area.locator("th")).toHaveCount(2);
  await expect(area.locator("table")).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(area).not.toBeFocused();
});

test("a callout can be made, and the unlisted Ctrl+E does nothing", async ({ page }) => {
  const area = await openNewLesson(page, "callout");
  await area.click();
  await page.keyboard.type("Remember this");
  await page.getByRole("button", { name: /^Callout/ }).click();
  await expect(area.locator('div[data-callout]')).toHaveCount(1);
  await page.keyboard.press("Control+e");
  expect(await area.locator("code").count()).toBe(0);
});