import { test, expect, type Page } from "@playwright/test";

// Limits: the TRD script budget, and generous ceilings that only catch regressions.
// Time depends on the distance to the database, so it is a ceiling, not a target.
const SCRIPT_BUDGET_BYTES = 170 * 1024;
const MAX_REQUESTS = 40;
const MAX_TTFB_MS = 15_000;

type Sample = { scriptBytes: number; requests: number; ttfb: number };

async function measure(page: Page, path: string): Promise<Sample> {
  let scriptBytes = 0;
  let requests = 0;
  page.on("response", async (res) => {
    requests += 1;
    if (res.request().resourceType() !== "script") return;
    const len = Number((await res.allHeaders())["content-length"] ?? 0);
    // Compressed responses may lack content-length, so fall back to the body size.
    scriptBytes += len || (await res.body().catch(() => Buffer.alloc(0))).length;
  });
  await page.goto(path, { waitUntil: "networkidle" });
  const ttfb = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    return nav.responseStart - nav.requestStart;
  });
  return { scriptBytes, requests, ttfb };
}

async function firstLessonPath(page: Page) {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: /^Demo: Reading the web/ }).first().click();
  const href = await page.getByRole("link", { name: "Welcome to the course" }).first().getAttribute("href");
  return { course: page.url().replace(/^https?:\/\/[^/]+/, ""), lesson: href! };
}

test("learner pages stay within the script budget and request limits", async ({ page }) => {
  test.setTimeout(180_000);
  const { course, lesson } = await firstLessonPath(page);
  const pages = ["/dashboard", course, lesson, "/preferences"];

  const rows: string[] = [];
  for (const path of pages) {
    const s = await measure(page, path);
    rows.push(
      `${path.replace(/[0-9a-f-]{36}/g, ":id").padEnd(48)} scripts ${(s.scriptBytes / 1024).toFixed(0)} kB, ${s.requests} requests, first byte ${Math.round(s.ttfb)} ms`,
    );
    expect(s.scriptBytes, `${path} script size`).toBeLessThanOrEqual(SCRIPT_BUDGET_BYTES);
    expect(s.requests, `${path} requests`).toBeLessThanOrEqual(MAX_REQUESTS);
    expect(s.ttfb, `${path} first byte`).toBeLessThanOrEqual(MAX_TTFB_MS);
  }
  console.log("\nPERFORMANCE\n" + rows.join("\n"));
});