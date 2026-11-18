import { describe, expect, it } from "vitest";
import contract from "./contract.json";
import { contentKey, sameContent, toEditorDoc, toStoredDoc } from "./convert";
import { LIMITS } from "./format";

type Fixture = { name: string; editor: unknown; stored: unknown };
const fixtures = contract.fixtures as unknown as Fixture[];

const t = (text: string, marks?: unknown[]) => (marks ? { type: "text", text, marks } : { type: "text", text });
const p = (...content: unknown[]) => ({ type: "paragraph", attrs: { textAlign: "left", fontSize: null }, content });
const blank = () => ({ type: "paragraph", attrs: { textAlign: "left", fontSize: null } });
const doc = (...content: unknown[]) => ({ type: "doc", content });

describe("the contract with the server", () => {
  it("has the same limits as the server", () => {
    expect(LIMITS).toEqual(contract.limits);
  });

  it("has at least ten fixtures", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(10);
  });

  for (const f of fixtures) {
    it(`turns the editor's content into the saved form: ${f.name}`, () => {
      const r = toStoredDoc(f.editor);
      expect(r.problems).toEqual([]);
      expect(r.doc).toEqual(f.stored);
    });

    it(`leaves saved content unchanged when it is converted again: ${f.name}`, () => {
      expect(toStoredDoc(f.stored).doc).toEqual(f.stored);
    });

    it(`survives a round trip through the editor: ${f.name}`, () => {
      expect(toStoredDoc(toEditorDoc(f.stored)).doc).toEqual(f.stored);
    });
  }
});

describe("blank paragraphs", () => {
  it("are removed at the top level and counted, but not announced", () => {
    const r = toStoredDoc(doc(blank(), p(t("Keep")), blank(), blank()));
    expect(r.doc.content).toHaveLength(1);
    expect(r.blankParagraphsRemoved).toBe(3);
    expect(r.notes).toEqual([]);
  });

  it("remove a quote that has nothing left in it", () => {
    const r = toStoredDoc(doc({ type: "blockquote", content: [blank()] }));
    expect(r.doc.content).toEqual([]);
    expect(r.blankParagraphsRemoved).toBe(1);
  });

  it("treat spaces and line breaks alone as blank", () => {
    const r = toStoredDoc(doc(p(t("   ")), p({ type: "hardBreak" })));
    expect(r.doc.content).toEqual([]);
    expect(r.blankParagraphsRemoved).toBe(2);
  });
});

describe("things that are changed so the lesson can be saved", () => {
  it("removes links with unsafe addresses, keeps the text, and says so", () => {
    const bad = ["javascript:alert(1)", "data:text/html,x", "/relative", ""];
    for (const href of bad) {
      const r = toStoredDoc(doc(p(t("x", [{ type: "link", attrs: { href } }]))));
      expect(r.doc.content[0].content).toEqual([{ type: "text", text: "x" }]);
      expect(r.notes[0], href).toContain("1 link was removed");
    }
  });

  it("removes strikethrough and other unsupported formatting, keeps the text, and says so", () => {
    const r = toStoredDoc(doc(p(t("old", [{ type: "strike" }, { type: "textStyle", attrs: { color: "red" } }]))));
    expect(r.doc.content[0].content).toEqual([{ type: "text", text: "old" }]);
    expect(r.notes[0]).toContain("2 pieces of unsupported formatting were removed");
  });

  it("removes unsupported elements and says how many", () => {
    const r = toStoredDoc(doc({ type: "codeBlock", content: [t("x")] }, { type: "horizontalRule" }, p(t("kept"))));
    expect(r.doc.content).toHaveLength(1);
    expect(r.notes[0]).toContain("2 unsupported elements were removed");
  });

  it("turns headings outside levels 2 to 4 into normal paragraphs, keeping their text", () => {
    const r = toStoredDoc(
      doc(
        { type: "heading", attrs: { level: 1, textAlign: "left" }, content: [t("Title")] },
        { type: "heading", attrs: { level: 5, textAlign: "left" }, content: [t("Deep")] },
      ),
    );
    expect(r.doc.content.map((n) => n.type)).toEqual(["paragraph", "paragraph"]);
    expect(r.doc.content[0].content).toEqual([{ type: "text", text: "Title" }]);
    expect(r.notes[0]).toContain("2 headings were changed to normal text");
  });

  it("keeps an empty heading, so the publish check can point it out", () => {
    const r = toStoredDoc(doc({ type: "heading", attrs: { level: 2, textAlign: "left" } }));
    expect(r.doc.content).toEqual([{ type: "heading", attrs: { level: 2 } }]);
  });

  it("drops empty text pieces and invalid values without failing", () => {
    const r = toStoredDoc(
      doc({
        type: "paragraph",
        attrs: { textAlign: 'center" onclick="x', fontSize: "99" },
        content: [{ type: "text", text: "" }, t("a")],
      }),
    );
    expect(r.doc.content).toEqual([{ type: "paragraph", content: [{ type: "text", text: "a" }] }]);
    expect(r.problems).toEqual([]);
  });

  it("drops an image or video that is not linked to an uploaded file", () => {
    const r = toStoredDoc(
      doc(
        { type: "image", attrs: { assetId: "not-an-id", alt: "x" } },
        { type: "video", attrs: { videoId: "nope" } },
      ),
    );
    expect(r.doc.content).toEqual([]);
    expect(r.notes[0]).toContain("2 unsupported elements were removed");
  });
});

describe("things that stop a lesson from being saved", () => {
  const nest = (levels: number): unknown => ({
    type: "bulletList",
    content: [{ type: "listItem", content: levels > 1 ? [p(t("x")), nest(levels - 1)] : [p(t("x"))] }],
  });
  const cell = (type = "tableCell", attrs: unknown = { colspan: 1, rowspan: 1 }) => ({
    type,
    attrs,
    content: [p(t("x"))],
  });

  it("allows four list levels and not five", () => {
    expect(toStoredDoc(doc(nest(4))).problems).toEqual([]);
    const r = toStoredDoc(doc(nest(5)));
    expect(r.problems[0]).toContain("nested at most 4 levels");
  });

  it("allows 100 table rows and not 101", () => {
    const rows = (n: number) => Array.from({ length: n }, () => ({ type: "tableRow", content: [cell()] }));
    expect(toStoredDoc(doc({ type: "table", content: rows(100) })).problems).toEqual([]);
    expect(toStoredDoc(doc({ type: "table", content: rows(101) })).problems[0]).toContain("at most 100 rows");
  });

  it("allows 20 table columns and not 21", () => {
    const row = (n: number) => ({ type: "tableRow", content: Array.from({ length: n }, () => cell()) });
    expect(toStoredDoc(doc({ type: "table", content: [row(20)] })).problems).toEqual([]);
    expect(toStoredDoc(doc({ type: "table", content: [row(21)] })).problems[0]).toContain("at most 20 columns");
  });

  it("refuses merged table cells", () => {
    const merged = { type: "table", content: [{ type: "tableRow", content: [cell("tableCell", { colspan: 2, rowspan: 1 })] }] };
    expect(toStoredDoc(doc(merged)).problems[0]).toContain("Merged table cells");
    const tall = { type: "table", content: [{ type: "tableRow", content: [cell("tableCell", { colspan: 1, rowspan: 3 })] }] };
    expect(toStoredDoc(doc(tall)).problems[0]).toContain("Merged table cells");
  });

  it("allows 20000 characters in one piece of text and not 20001", () => {
    expect(toStoredDoc(doc(p(t("x".repeat(20_000))))).problems).toEqual([]);
    expect(toStoredDoc(doc(p(t("x".repeat(20_001))))).problems[0]).toContain("too long");
  });

  it("stops a lesson with too many elements, and not one just under the limit", () => {
    const many = (n: number) => Array.from({ length: n }, () => p(t("x")));
    expect(toStoredDoc(doc(...many(2400))).problems).toEqual([]);
    expect(toStoredDoc(doc(...many(2600))).problems).toContain("This lesson is too long. Split it into two lessons.");
  });

  it("says so when the content is not a document at all", () => {
    for (const input of [null, undefined, "x", 5, [], { type: "paragraph" }]) {
      const r = toStoredDoc(input);
      expect(r.problems, JSON.stringify(input)).toHaveLength(1);
      expect(r.doc.content).toEqual([]);
    }
  });
});

describe("opening a lesson in the editor", () => {
  it("gives an empty lesson one empty paragraph to type in", () => {
    expect(toEditorDoc({ type: "doc", content: [] }).content).toEqual([{ type: "paragraph" }]);
    expect(toEditorDoc(null).content).toEqual([{ type: "paragraph" }]);
    expect(toEditorDoc("junk").content).toEqual([{ type: "paragraph" }]);
  });

  it("works on a copy, so the stored lesson is never changed", () => {
    const stored = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }] };
    const before = JSON.stringify(stored);
    const copy = toEditorDoc(stored);
    copy.content.push({ type: "paragraph" });
    expect(JSON.stringify(stored)).toBe(before);
  });

  it("does not change the content it converts", () => {
    const input = doc(p(t("a", [{ type: "link", attrs: { href: "https://example.org" } }])), blank());
    const before = JSON.stringify(input);
    toStoredDoc(input);
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe("comparing content", () => {
  it("ignores the order of keys, which a database may change", () => {
    expect(contentKey({ a: 1, b: { c: 2, d: [1, { e: 1, f: 2 }] } })).toBe(
      contentKey({ b: { d: [1, { f: 2, e: 1 }], c: 2 }, a: 1 }),
    );
  });

  it("notices real differences, including the order of list items", () => {
    expect(sameContent({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(sameContent({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameContent({ a: 1 }, { a: 1 })).toBe(true);
  });
});