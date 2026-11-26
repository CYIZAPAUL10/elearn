import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { SHORTCUTS, NOT_AVAILABLE, describeShortcut } from "../src/lib/editor/shortcuts";
import { openNewLesson } from "./helpers";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SLOW = { timeout: 30_000 };

test("the shortcuts dialog lists everything, closes with Esc and returns focus", async ({ page }) => {
  await openNewLesson(page, "dialog help");
  const button = page.getByRole("button", { name: /^Keyboard shortcuts/ });
  await button.click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible(SLOW);

  for (const s of SHORTCUTS) {
    await expect(dialog.getByText(describeShortcut(s, "windows"), { exact: true }), s.id).toBeVisible();
  }
  for (const n of NOT_AVAILABLE) await expect(dialog.getByText(n, { exact: true })).toBeVisible();
  await expect(dialog.getByText(/Backspace/)).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
});

test("a selected text becomes a link", async ({ page }) => {
  const area = await openNewLesson(page, "dialog link");
  await area.click();
  await page.keyboard.type("Course timetable");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Insert or edit a link" });
  await expect(dialog).toBeVisible(SLOW);
  await expect(dialog.getByLabel("Link text")).toHaveCount(0);

  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(results.violations).toEqual([]);

  await dialog.getByLabel("Web address").fill("https://example.org");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(area.locator('a[href="https://example.org/"]')).toHaveText("Course timetable");
  await expect(area).toBeFocused();
});

test("a wrong address is explained, the dialog stays open, and Esc cancels", async ({ page }) => {
  const area = await openNewLesson(page, "dialog bad");
  await area.click();
  await page.keyboard.type("Some text");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Insert or edit a link" });
  await dialog.getByLabel("Web address").fill("example.org");
  await dialog.getByRole("button", { name: "Add link" }).click();
  const summary = dialog.locator("[data-error-summary]");
  await expect(summary).toBeFocused(SLOW);
  await expect(summary).toContainText("https://");
  await expect(dialog).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(area).toBeFocused();
  await expect(area.locator("a")).toHaveCount(0);
});

test("with nothing selected the dialog asks for the link text, and refuses a bare address as text", async ({ page }) => {
  const area = await openNewLesson(page, "dialog text");
  await area.click();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Insert or edit a link" });
  await expect(dialog.getByLabel("Link text")).toBeVisible(SLOW);

  await dialog.getByLabel("Web address").fill("https://example.org");
  await dialog.getByLabel("Link text").fill("https://example.org");
  await dialog.getByRole("button", { name: "Add link" }).click();
  await expect(dialog.locator("[data-error-summary]")).toContainText("describe where it goes");

  await dialog.getByLabel("Link text").fill("Our website");
  await dialog.getByRole("button", { name: "Add link" }).click();
  await expect(dialog).toBeHidden();
  await expect(area.locator("a")).toHaveText("Our website");
});

test("a link can be removed", async ({ page }) => {
  const area = await openNewLesson(page, "dialog remove");
  await area.click();
  await page.keyboard.type("Timetable");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Insert or edit a link" });
  await dialog.getByLabel("Web address").fill("https://example.org");
  await dialog.getByRole("button", { name: "Add link" }).click();
  await expect(area.locator("a")).toHaveCount(1);

  await area.locator("a").click();
  await page.keyboard.press("Control+k");
  await expect(dialog.getByLabel("Web address")).toHaveValue("https://example.org/");
  await dialog.getByRole("button", { name: "Remove link" }).click();
  await expect(area.locator("a")).toHaveCount(0);
  await expect(area).toContainText("Timetable");
});

test("the ribbon has Link and Keyboard shortcuts buttons that open the dialogs", async ({ page }) => {
  await openNewLesson(page, "dialog ribbon");
  await page.getByRole("button", { name: /^Insert or edit a link \(Ctrl\+K\)/ }).click();
  await expect(page.getByRole("dialog", { name: "Insert or edit a link" })).toBeVisible(SLOW);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Insert or edit a link/ })).toBeFocused();
});

test("the image dialog needs a file and a description, or the decorative tick", async ({ page }) => {
  await openNewLesson(page, "dialog image");
  await page.getByRole("button", { name: "Insert image" }).click();
  const dialog = page.getByRole("dialog", { name: "Insert an image" });
  await expect(dialog).toBeVisible(SLOW);
  await dialog.getByRole("button", { name: "Insert image" }).click();
  const summary = dialog.locator("[data-error-summary]");
  await expect(summary).toBeFocused(SLOW);
  await expect(summary).toContainText("Choose an image file.");
  await expect(summary).toContainText("Describe the image");

  const axe = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(axe.violations).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("a file over 5 MB is refused before anything is uploaded", async ({ page }) => {
  await openNewLesson(page, "dialog big");
  let uploads = 0;
  page.on("request", (r) => {
    if (r.url().includes("/media/sign") || r.url().includes("api.cloudinary.com")) uploads += 1;
  });
  await page.getByRole("button", { name: "Insert image" }).click();
  const dialog = page.getByRole("dialog", { name: "Insert an image" });
  await dialog.getByLabel("Image file").setInputFiles({
    name: "big.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await dialog.getByLabel("Description of the image").fill("A big picture");
  await dialog.getByRole("button", { name: "Insert image" }).click();
  await expect(dialog.locator("[data-error-summary]")).toContainText("5 MB");
  expect(uploads).toBe(0);
});

test("the video dialog asks for everything before it uploads anything", async ({ page }) => {
  await openNewLesson(page, "dialog video");
  let uploads = 0;
  page.on("request", (r) => {
    if (r.url().includes("/media/sign") || r.url().includes("api.cloudinary.com")) uploads += 1;
  });
  await page.getByRole("button", { name: "Insert video" }).click();
  const dialog = page.getByRole("dialog", { name: "Insert a video" });
  await expect(dialog).toBeVisible(SLOW);
  await dialog.getByRole("button", { name: "Insert video" }).click();
  const summary = dialog.locator("[data-error-summary]");
  await expect(summary).toBeFocused(SLOW);
  for (const text of ["Choose a video file.", "Choose the caption file", "Add the transcript", "Say whether the video"]) {
    await expect(summary).toContainText(text);
  }
  expect(uploads).toBe(0);

  await dialog.getByLabel("Yes, and I will describe it").check();
  await dialog.getByRole("button", { name: "Insert video" }).click();
  await expect(summary).toContainText("Describe what the video shows");

  const axe = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(axe.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});