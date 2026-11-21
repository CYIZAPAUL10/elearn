import { describe, expect, it } from "vitest";
import { buildOutline, editorIndexForStored, positionOfBlock } from "./outline";

const t = (text: string, marks?: unknown[]) => (marks ? { type: "text", text, marks } : { type: "text", text });
const link = (href: string) => ({ type: "link", attrs: { href } });
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const blank = () => ({ type: "paragraph" });
const h = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [t(text)] });
const doc = (...content: unknown[]) => ({ type: "doc", content });

describe("the outline", () => {
  it("lists headings with their level, in order, and skips plain paragraphs", () => {
    const items = buildOutline(doc(p(t("intro")), h(2, "First"), h(3, "Detail"), h(2, "Second")));
    expect(items.map((i) => [i.kind, i.level, i.label, i.index])).toEqual([
      ["heading", 2, "First", 1],
      ["heading", 3, "Detail", 2],
      ["heading", 2, "Second", 3],
    ]);
  });

  it("names an empty heading, an image without a description, and a video", () => {
    const items = buildOutline(
      doc(
        { type: "heading", attrs: { level: 2 } },
        { type: "image", attrs: { assetId: "x", alt: "", decorative: false } },
        { type: "image", attrs: { assetId: "y", alt: "A chart" } },
        { type: "video", attrs: { videoId: "z" } },
      ),
    );
    expect(items.map((i) => i.label)).toEqual(["(empty heading)", "(no description)", "A chart", "Video"]);
  });

  it("describes a table by its size", () => {
    const cell = { type: "tableCell", content: [p(t("x"))] };
    const row = { type: "tableRow", content: [cell, cell, cell] };
    const items = buildOutline(doc({ type: "table", content: [row, row] }));
    expect(items).toEqual([{ id: "0-table", kind: "table", label: "2 rows, 3 columns", index: 0 }]);
  });

  it("lists each link once, even when its text has several formats, and also links inside lists", () => {
    const items = buildOutline(
      doc(
        p(t("See "), t("the ", [link("https://a.org")]), t("timetable", [link("https://a.org"), { type: "bold" }]), t(" and "), t("rules", [link("https://b.org")])),
        { type: "bulletList", content: [{ type: "listItem", content: [p(t("Help", [link("https://c.org")]))] }] },
      ),
    );
    expect(items.map((i) => [i.kind, i.label, i.index])).toEqual([
      ["link", "the timetable", 0],
      ["link", "rules", 0],
      ["link", "Help", 1],
    ]);
  });

  it("lists a heading before the links inside it", () => {
    const items = buildOutline(doc({ type: "heading", attrs: { level: 2 }, content: [t("Go", [link("https://a.org")])] }));
    expect(items.map((i) => i.kind)).toEqual(["heading", "link"]);
  });

  it("copes with things that are not documents", () => {
    for (const v of [null, undefined, "x", 5, [], {}, { type: "doc" }]) expect(buildOutline(v)).toEqual([]);
  });
});

describe("finding the same block in the editor", () => {
  it("skips blank paragraphs, which are not saved", () => {
    const d = doc(blank(), h(2, "A"), blank(), p(t("B")), blank());
    expect(editorIndexForStored(d, 0)).toBe(1);
    expect(editorIndexForStored(d, 1)).toBe(3);
    expect(editorIndexForStored(d, 2)).toBeNull();
  });

  it("matches one to one when nothing is dropped, and refuses impossible numbers", () => {
    const d = doc(p(t("a")), p(t("b")));
    expect(editorIndexForStored(d, 0)).toBe(0);
    expect(editorIndexForStored(d, 1)).toBe(1);
    expect(editorIndexForStored(d, -1)).toBeNull();
    expect(editorIndexForStored(null, 0)).toBeNull();
  });

  it("skips blocks the converter removes", () => {
    const d = doc({ type: "codeBlock", content: [t("x")] }, p(t("kept")));
    expect(editorIndexForStored(d, 0)).toBe(1);
  });
});

describe("block positions", () => {
  it("adds up the size of the blocks before", () => {
    expect(positionOfBlock([5, 7, 3], 0)).toBe(0);
    expect(positionOfBlock([5, 7, 3], 2)).toBe(12);
  });
});