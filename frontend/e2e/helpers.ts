import { expect, type Page } from "@playwright/test";

// Waits until React has attached to the form, so a click is never handled
// before the form's action is wired up.
export async function hydrated(page: Page, selector = "main form") {
  await page.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps"));
  }, selector);
}

// Makes a course, a module and a lesson through the API with the signed-in
// session, opens the editor on it, and returns the editing area.
export async function openNewLesson(page: Page, name: string) {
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
    const need = <T,>(value: unknown, key: string, step: string): T => {
    const v = (value as Record<string, unknown> | null)?.[key];
    if (!v) throw new Error(`Setup failed at "${step}": ${JSON.stringify(value)}`);
    return v as T;
  };
  const course = need<{ id: string }>(await post("/courses", { title: `E2E editor ${name} ${Date.now()}` }), "course", "create course");
  const mod = need<{ id: string }>(await post(`/courses/${course.id}/modules`, { title: "Module" }), "module", "create module");
  const lesson = need<{ id: string }>(await post(`/courses/${course.id}/modules/${mod.id}/lessons`, { title: "Test lesson" }), "lesson", "create lesson");
  await page.goto(`/studio/courses/${course.id}/lessons/${lesson.id}`);
  const area = page.locator('[contenteditable="true"]');
  await expect(area).toBeVisible({ timeout: 30_000 });
  return area;
}// Makes a course through the API with the signed-in session and returns its id.
export async function newCourse(page: Page, name: string): Promise<string> {
  await page.goto("/dashboard");
  const token = await page.evaluate(async () => {
    const r = await fetch("/api/auth/csrf", { credentials: "same-origin" });
    return ((await r.json()) as { csrfToken: string }).csrfToken;
  });
  const res = await page.evaluate(
    async ([t, title]) => {
      const r = await fetch("/api/courses", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", "x-csrf-token": t },
        body: JSON.stringify({ title }),
      });
      return r.json();
    },
    [token, `E2E certificate ${name} ${Date.now()}`] as const,
  );
  const id = (res as { course?: { id?: string } } | null)?.course?.id;
  if (!id) throw new Error(`Setup failed at "create course": ${JSON.stringify(res)}`);
  return id;
}