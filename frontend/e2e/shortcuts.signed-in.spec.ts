import { test, expect, type Locator, type Page } from "@playwright/test";
import { SHORTCUTS, formatKeys } from "../src/lib/editor/shortcuts";
import { openNewLesson } from "./helpers";

const SLOW = { timeout: 30_000 };
type Ctx = { page: Page; area: Locator };
type Step = (c: Ctx) => Promise<void>;
type Case = { setup?: Step; check: Step };

const toPlaywright = (keys: string) => keys.replace(/Mod/g, "Control").replace(/^Esc$/, "Escape");
const keysOf = (id: string) => {
  const s = SHORTCUTS.find((x) => x.id === id);
  if (!s) throw new Error(`No shortcut with id ${id}`);
  return toPlaywright(s.keys);
};

const typed = (text: string): Step => async ({ page, area }) => {
  await area.click();
  await page.keyboard.type(text);
};
const press = (id: string): Step => async ({ page }) => {
  await page.keyboard.press(keysOf(id));
};
const all: Step = async ({ page }) => {
  await page.keyboard.press("Control+a");
};
const steps = (...list: Step[]): Step => async (c) => {
  for (const s of list) await s(c);
};
const list: Step = steps(typed("- one"), async ({ page }) => {
  await page.keyboard.press("Enter");
  await page.keyboard.type("two");
});

const count = (selector: string, n: number): Step => async ({ area }) => {
  await expect(area.locator(selector)).toHaveCount(n);
};
const heading = (level: number): Case => ({ setup: typed("Text"), check: count(`h${level}`, 1) });
const align = (id: string, value: string): Case => ({
  setup: steps(typed("x")),
  check: count(`p[data-align="${value}"]`, 1),
  ...(id === "left" ? {} : {}),
});

const cases: Record<string, Case> = {
  bold: { setup: steps(typed("word"), all), check: count("strong", 1) },
  italic: { setup: steps(typed("word"), all), check: count("em", 1) },
  underline: { setup: steps(typed("word"), all), check: count("u", 1) },
  clear: { setup: steps(typed("word"), all, async ({ page }) => page.keyboard.press("Control+b")), check: count("strong", 0) },
  linebreak: {
    setup: typed("a"),
    check: async ({ page, area }) => {
      await page.keyboard.type("b");
      await expect(area.locator("p br:not(.ProseMirror-trailingBreak)")).toHaveCount(1);
    },
  },
  paragraph: { setup: typed("## Title"), check: count("h2", 0) },
  heading2: heading(2),
  heading3: heading(3),
  heading4: heading(4),
  quote: { setup: typed("Text"), check: count("blockquote", 1) },
  bullets: { setup: typed("Text"), check: count("ul", 1) },
  numbers: { setup: typed("Text"), check: count("ol", 1) },
  indent: { setup: list, check: count("ul ul", 1) },
  outdent: { setup: steps(list, press("indent")), check: count("ul ul", 0) },
  left: { setup: steps(typed("x"), press("center")), check: count("p[data-align]", 0) },
  center: align("center", "center"),
  right: align("right", "right"),
  justify: align("justify", "justify"),
  link: {
    check: async ({ page }) => {
      await expect(page.getByRole("dialog", { name: "Insert or edit a link" })).toBeVisible(SLOW);
    },
  },
  undo: { setup: typed("abc"), check: async ({ area }) => expect(area).toHaveText("") },
  redo: { setup: steps(typed("abc"), press("undo")), check: async ({ area }) => expect(area).toContainText("abc") },
  redo2: { setup: steps(typed("abc"), press("undo")), check: async ({ area }) => expect(area).toContainText("abc") },
  save: {
    setup: typed("saved by the keyboard"),
    check: async ({ page }) => {
      await expect(page.locator("#editor-status")).toHaveText("Saved", SLOW);
    },
  },
  find: {
    setup: typed("some text"),
    check: async ({ page }) => {
      await expect(page.getByLabel("Find", { exact: true })).toBeFocused(SLOW);
    },
  },
  ribbon: {
    check: async ({ page }) => {
      await expect(page.locator('[role="toolbar"] button:focus')).toHaveCount(1);
    },
  },
    editor: {
    setup: steps(typed("x"), press("ribbon")),
    check: async ({ area }) => expect(area).toBeFocused(),
  },
  help: {
    check: async ({ page }) => {
      await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible(SLOW);
    },
  },
};

test("every shortcut on the list has a test, and no test is left over", () => {
  expect(Object.keys(cases).sort()).toEqual(SHORTCUTS.map((s) => s.id).sort());
});

for (const s of SHORTCUTS) {
  test(`${s.action} (${formatKeys(s.keys, "windows")}) works`, async ({ page }) => {
    test.skip(s.id === "save" && !process.env.E2E_PROD, "saving is only reliable against the production build");
    test.setTimeout(120_000);
    const c = cases[s.id];
    expect(c, `no case for ${s.id}`).toBeDefined();
    const area = await openNewLesson(page, `shortcut ${s.id}`);
    const ctx = { page, area };
    if (c.setup) await c.setup(ctx);
    else await area.click();
    await page.keyboard.press(toPlaywright(s.keys));
    await c.check(ctx);
  });
}