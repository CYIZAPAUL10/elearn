import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderLesson, safeHref, type RenderOptions } from "./render";

const ID = "11111111-1111-4111-8111-111111111111";

const html = (doc: unknown, options?: RenderOptions) =>
  renderToStaticMarkup(createElement(Fragment, null, ...renderLesson(doc, options)));
const t = (text: string, marks?: unknown[]) => (marks ? { type: "text", text, marks } : { type: "text", text });
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const doc = (...content: unknown[]) => ({ type: "doc", content });
const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [t(text)] });

const ALLOWED_TAGS = new Set([
  "p", "h2", "h3", "h4", "ul", "ol", "li", "strong", "em", "u", "code", "a", "br",
  "blockquote", "div", "table", "thead", "tbody", "tr", "th", "td", "figure", "img",
]);
const ALLOWED_ATTRS = new Set([
  "class", "href", "rel", "scope", "role", "aria-label", "tabindex", "src", "alt", "loading",
]);

// Text is always escaped, so any literal "<" followed by a letter is a real tag.
function assertSafeMarkup(markup: string) {
  const tags = markup.match(/<[a-zA-Z][^>]*>/g) ?? [];
  for (const tag of tags) {
    const name = /^<([a-zA-Z][a-zA-Z0-9]*)/.exec(tag)![1].toLowerCase();
    expect(ALLOWED_TAGS.has(name), `tag <${name}> in ${tag}`).toBe(true);
    const bare = tag.replace(/"[^"]*"/g, '""');
    for (const m of bare.matchAll(/\s([a-zA-Z-]+)=/g)) {
      expect(ALLOWED_ATTRS.has(m[1].toLowerCase()), `attribute ${m[1]} in ${tag}`).toBe(true);
    }
  }
}

describe("lesson renderer: structure", () => {
  it("renders headings, formatting and nested lists", () => {
    const out = html(
      doc(
        heading(2, "Intro"),
        p(t("Hello ", [{ type: "bold" }]), t("world", [{ type: "italic" }, { type: "underline" }]), t(" code", [{ type: "code" }])),
        {
          type: "bulletList",
          content: [{
            type: "listItem",
            content: [p(t("One")), { type: "orderedList", content: [{ type: "listItem", content: [p(t("Nested"))] }] }],
          }],
        },
      ),
    );
    expect(out).toContain("<h2>Intro</h2>");
    expect(out).toContain("<strong>Hello </strong>");
    expect(out).toContain("<u><em>world</em></u>");
    expect(out).toContain("<code> code</code>");
    expect(out).toContain("<ul><li><p>One</p><ol><li><p>Nested</p></li></ol></li></ul>");
    assertSafeMarkup(out);
  });

  it("renders links without opening new windows", () => {
    const out = html(doc(p(t("Course timetable", [{ type: "link", attrs: { href: "https://example.org/a" } }]))));
    expect(out).toContain('<a href="https://example.org/a" rel="noopener noreferrer">Course timetable</a>');
    expect(out).not.toContain("target=");
  });

  it("renders quotes and callouts without relying on colour", () => {
    const out = html(doc({ type: "blockquote", content: [p(t("Quote"))] }, { type: "callout", content: [p(t("Note"))] }));
    expect(out).toContain("<blockquote><p>Quote</p></blockquote>");
    expect(out).toContain('role="note"');
    assertSafeMarkup(out);
  });

  it("skips empty paragraphs and headings, and headings outside levels 2 to 4", () => {
    const out = html(
      doc(
        p(),
        { type: "paragraph" },
        p(t("   ")),
        { type: "heading", attrs: { level: 2 } },
        heading(1, "Title level"),
        heading(5, "Too deep"),
      ),
    );
    expect(out).toBe("");
  });

  it("uses classes for alignment and size, and ignores invalid values", () => {
    const ok = html(doc({ type: "paragraph", attrs: { textAlign: "center", fontSize: "18" }, content: [t("Text")] }));
    expect(ok).toContain('<p class="lesson-align-center lesson-size-18">Text</p>');

    const bad = html(
      doc({ type: "paragraph", attrs: { textAlign: 'center" onclick="x', fontSize: "99" }, content: [t("Text")] }),
    );
    expect(bad).toBe("<p>Text</p>");
  });

  it("renders a table with a header row inside a labelled region", () => {
    const header = (s: string) => ({ type: "tableHeader", content: [p(t(s))] });
    const cell = (s: string) => ({ type: "tableCell", content: [p(t(s))] });
    const out = html(
      doc({
        type: "table",
        content: [
          { type: "tableRow", content: [header("Name"), header("Cost")] },
          { type: "tableRow", content: [cell("NVDA"), cell("Free")] },
        ],
      }),
    );
    expect(out).toContain('role="region"');
    expect(out).toContain('aria-label="Table 1"');
    expect(out).toContain('tabindex="0"');
    expect(out).toContain('<thead><tr><th scope="col"><p>Name</p></th><th scope="col"><p>Cost</p></th></tr></thead>');
    expect(out).toContain("<tbody><tr><td><p>NVDA</p></td><td><p>Free</p></td></tr></tbody>");
    assertSafeMarkup(out);
  });

  it("does not invent a header row, and numbers several tables", () => {
    const cell = (s: string) => ({ type: "tableCell", content: [p(t(s))] });
    const plain = { type: "table", content: [{ type: "tableRow", content: [cell("a")] }] };
    const out = html(doc(plain, plain));
    expect(out).not.toContain("<thead");
    expect(out).toContain('aria-label="Table 1"');
    expect(out).toContain('aria-label="Table 2"');
  });

  it("shows videos as a note until the player exists", () => {
    const out = html(doc({ type: "video", attrs: { videoId: ID } }));
    expect(out).toContain("lesson-media-note");
  });

    it("shows the player supplied for a video, and a note when none is available", () => {
    const d = doc({ type: "video", attrs: { videoId: ID } });
    expect(html(d, { renderVideo: () => createElement("p", null, "PLAYER") })).toContain("PLAYER");
    expect(html(d, { renderVideo: () => null })).toContain("lesson-media-note");
  });
});

describe("lesson renderer: links", () => {
  const withLink = (href: string) => html(doc(p(t("x", [{ type: "link", attrs: { href } }]))));

  it("turns unsafe links into plain text", () => {
    const bad = [
      "javascript:alert(1)", "JaVaScRiPt:alert(1)", " javascript:alert(1)", "java\nscript:alert(1)",
      "data:text/html,<b>x</b>", "vbscript:x", "file:///etc/passwd", "/relative", "//evil.example", "",
    ];
    for (const href of bad) {
      const out = withLink(href);
      expect(out, href).toBe("<p>x</p>");
    }
  });

  it("keeps safe links", () => {
    for (const href of ["https://example.org/a?b=1", "http://example.org", "mailto:a@example.org"]) {
      expect(withLink(href), href).toContain("<a ");
    }
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref(undefined)).toBeNull();
  });
});

describe("lesson renderer: images", () => {
  const img = (alt: string, decorative = false, assetId = ID) => ({
    type: "image",
    attrs: { assetId, alt, decorative },
  });

  it("shows the description as text while images are not available", () => {
    const out = html(doc(img("A chart of enrolment")));
    expect(out).toContain('<p class="lesson-media-note">Image: A chart of enrolment</p>');
    expect(out).not.toContain("<img");
    expect(html(doc(img("", true)))).toBe("");
  });

  it("renders an image with its description when an address is available", () => {
    const options = { imageUrl: () => "https://media.example/a.png" };
    const out = html(doc(img("A chart")), options);
    expect(out).toContain('src="https://media.example/a.png"');
    expect(out).toContain('alt="A chart"');
    expect(html(doc(img("Ignored", true)), options)).toContain('alt=""');
  });

  it("refuses unsafe addresses and unknown ids", () => {
    for (const url of ["javascript:alert(1)", "//evil.example/x.png", "/\\evil.example/x.png", "data:image/svg+xml,<svg onload=alert(1)>", "http://plain.example/x.png"]) {
      const out = html(doc(img("A chart")), { imageUrl: () => url });
      expect(out, url).not.toContain("<img");
      expect(out, url).toContain("lesson-media-note");
    }
    let called = false;
    html(doc(img("A chart", false, "not-an-id")), { imageUrl: () => ((called = true), "https://media.example/a.png") });
    expect(called).toBe(false);
  });
});

describe("lesson renderer: attack corpus", () => {
  const ATTACKS = [
    "<script>alert(1)</script>",
    '"><img src=x onerror=alert(1)>',
    "<svg onload=alert(1)>",
    "</p><iframe src=//evil.example></iframe>",
    '<a href="javascript:alert(1)">x</a>',
    "'; DROP TABLE lesson; --",
    "{{constructor.constructor('alert(1)')()}}",
    "&lt;b&gt;already escaped&lt;/b&gt;",
    "\u0000<b>nul</b>",
    "<style>body{display:none}</style>",
  ];

  it("escapes hostile text in every place text can appear", () => {
    const safeLink = [{ type: "link", attrs: { href: "https://example.org/" } }];
    for (const attack of ATTACKS) {
      const input = doc(
        p(t(attack)),
        p(t(attack, [{ type: "bold" }])),
        p(t(attack, safeLink)),
        heading(2, attack),
        { type: "bulletList", content: [{ type: "listItem", content: [p(t(attack))] }] },
        { type: "blockquote", content: [p(t(attack))] },
        { type: "callout", content: [p(t(attack))] },
        {
          type: "table",
          content: [{ type: "tableRow", content: [{ type: "tableHeader", content: [p(t(attack))] }] }],
        },
        { type: "image", attrs: { assetId: ID, alt: attack, decorative: false } },
      );
      for (const options of [undefined, { imageUrl: () => "https://media.example/a.png" }]) {
        assertSafeMarkup(html(input, options));
      }
    }
    expect(html(doc(p(t(ATTACKS[0]))))).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("drops unknown node types and unknown marks, and keeps the text", () => {
    const out = html(
      doc(
        { type: "script", content: [t("alert(1)")] },
        { type: "iframe", attrs: { src: "https://evil.example" } },
        { type: "codeBlock", content: [t("x")] },
        { type: "horizontalRule" },
        p(t("kept", [{ type: "strike" }, { type: "textStyle", attrs: { color: "red" } }])),
      ),
    );
    expect(out).toBe("<p>kept</p>");
  });

  it("never throws on things that are not documents", () => {
    for (const input of [null, undefined, "x", 5, [], {}, { type: "doc" }, { type: "doc", content: "x" }]) {
      expect(html(input), JSON.stringify(input)).toContain("could not be displayed");
    }
  });

  it("copes with very deep nesting", () => {
    const nest = (n: number): unknown => ({
      type: "bulletList",
      content: [{ type: "listItem", content: n > 1 ? [p(t("deep")), nest(n - 1)] : [p(t("deep"))] }],
    });
    const out = html(doc(nest(50)));
    expect((out.match(/<ul>/g) ?? []).length).toBeLessThanOrEqual(8);
  });

  it("stops after a fixed number of elements", () => {
    const many = Array.from({ length: 10000 }, () => p(t("x")));
    const out = html(doc(...many));
    expect((out.match(/<p>/g) ?? []).length).toBeLessThanOrEqual(2501);
    expect(out).toContain("too long to display completely");
    expect(html(doc(p(t("short"))))).not.toContain("too long");
  });
});