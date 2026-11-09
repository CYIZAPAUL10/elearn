import { describe, it, expect } from "vitest";
import { canPublish, checkDocument, readingGrade, type CheckContext } from "../src/modules/content/checker";
import type { Block, Doc, Heading, Inline, Paragraph, TextMark, TextNode } from "../src/modules/content/schema";

const ID = "11111111-1111-4111-8111-111111111111";
const LINK: TextMark = { type: "link", attrs: { href: "https://example.org/a" } };

const t = (text: string, marks?: TextMark[]): TextNode => (marks ? { type: "text", text, marks } : { type: "text", text });
const p = (text: string, attrs?: Paragraph["attrs"]): Paragraph => ({
  type: "paragraph",
  ...(attrs ? { attrs } : {}),
  content: [t(text)],
});
const pi = (...content: Inline[]): Paragraph => ({ type: "paragraph", content });
const h = (level: 2 | 3 | 4, text: string): Heading => ({ type: "heading", attrs: { level }, content: [t(text)] });
const doc = (...content: Block[]): Doc => ({ type: "doc", content });
const rules = (d: Doc, ctx?: CheckContext) => checkDocument(d, ctx).map((i) => i.rule);
const image = (alt: string, decorative = false): Block => ({ type: "image", attrs: { assetId: ID, alt, decorative } });
const table = (first: "tableHeader" | "tableCell"): Block => ({
  type: "table",
  content: [{ type: "tableRow", content: [{ type: first, content: [p("x")] }] }],
});
const video: Block = { type: "video", attrs: { videoId: ID } };

describe("headings", () => {
  it("passes a well structured lesson with no issues", () => {
    expect(rules(doc(h(2, "Intro"), p("A short sentence."), h(3, "Detail"), p("Another short sentence.")))).toEqual([]);
  });
  it("blocks a skipped level, and says where", () => {
    const issues = checkDocument(doc(h(2, "A"), p("x"), h(4, "B")));
    expect(issues.map((i) => i.rule)).toEqual(["HEADING_SKIPPED_LEVEL"]);
    expect(issues[0].severity).toBe("error");
    expect(issues[0].location).toEqual([2]);
  });
  it("blocks starting with Heading 3, because the title is Heading 1", () => {
    expect(rules(doc(h(3, "A")))).toContain("HEADING_SKIPPED_LEVEL");
  });
  it("allows going back up by any amount", () => {
    expect(rules(doc(h(2, "A"), h(3, "B"), h(4, "C"), h(2, "D")))).toEqual([]);
  });
  it("blocks empty headings", () => {
    expect(rules(doc(h(2, "   ")))).toContain("HEADING_EMPTY");
  });
});

describe("images and tables", () => {
  it("blocks an image without a description", () => {
    expect(rules(doc(image("")))).toEqual(["IMAGE_NO_ALT"]);
  });
  it("accepts a described image and a decorative image", () => {
    expect(rules(doc(image("A bar chart of enrolment by month")))).toEqual([]);
    expect(rules(doc(image("", true)))).toEqual([]);
  });
  it("warns when the description looks like a file name", () => {
    expect(rules(doc(image("IMG_1234.jpg")))).toEqual(["ALT_LOOKS_LIKE_FILENAME"]);
    expect(rules(doc(image("photo")))).toEqual([]);
  });
  it("blocks a table without a header row", () => {
    expect(rules(doc(table("tableCell")))).toEqual(["TABLE_NO_HEADER_ROW"]);
    expect(rules(doc(table("tableHeader")))).toEqual([]);
  });
});

describe("links", () => {
  it("blocks vague link text", () => {
    for (const text of ["click here", "Read more", "here", "https://example.org/a", "www.example.org"]) {
      expect(rules(doc(pi(t(text, [LINK])))), text).toEqual(["LINK_TEXT_NOT_DESCRIPTIVE"]);
    }
  });
  it("accepts descriptive link text", () => {
    expect(rules(doc(pi(t("Download the course timetable", [LINK]))))).toEqual([]);
  });
  it("joins link text that is split by formatting before judging it", () => {
    const split = pi(t("read ", [LINK]), t("more", [LINK, { type: "bold" }]));
    expect(rules(doc(split))).toEqual(["LINK_TEXT_NOT_DESCRIPTIVE"]);
  });
});

describe("text formatting", () => {
  it("warns about underlined text that is not a link, but not underlined links", () => {
    expect(rules(doc(pi(t("styled", [{ type: "underline" }]))))).toEqual(["UNDERLINE_NOT_LINK"]);
    expect(rules(doc(pi(t("Download the course timetable", [LINK, { type: "underline" }]))))).toEqual([]);
  });
  it("warns about justified text and not about left aligned text", () => {
    expect(rules(doc(p("Some text.", { textAlign: "justify" })))).toEqual(["JUSTIFIED_TEXT"]);
    expect(rules(doc(p("Some text.", { textAlign: "center" })))).toEqual([]);
  });
});

describe("length and reading level", () => {
  it("warns about a very long paragraph", () => {
    expect(rules(doc(p("word ".repeat(130))))).toContain("LONG_PARAGRAPH");
  });
  it("gives advice, not an error, for a long lesson", () => {
    const sentence = "Short words end here. ".repeat(25); // 100 words
    const issues = checkDocument(doc(...Array.from({ length: 9 }, () => p(sentence))));
    const long = issues.find((i) => i.rule === "LESSON_TOO_LONG");
    expect(long?.severity).toBe("advisory");
    expect(issues.some((i) => i.rule === "LONG_PARAGRAPH")).toBe(false);
  });
  it("gives reading level advice for hard text and none for easy text", () => {
    const hard = "Organizational accountability necessitates comprehensive interdepartmental communication. ".repeat(8);
    const easy = "The cat sat on the mat. ".repeat(10);
    expect(rules(doc(p(hard)))).toContain("READING_LEVEL");
    expect(rules(doc(p(easy)))).toEqual([]);
    expect(readingGrade(easy)).toBeLessThan(9);
    expect(readingGrade(hard)).toBeGreaterThan(9);
  });
});

describe("videos", () => {
  const complete = { hasCaptions: true, hasTranscript: true, audioDescription: "text_alternative" } as const;

  it("blocks a video that cannot be found", () => {
    expect(rules(doc(video), { videos: {} })).toEqual(["VIDEO_NOT_FOUND"]);
  });
  it("blocks missing captions, transcript and the visual description decision", () => {
    const ctx: CheckContext = { videos: { [ID]: { hasCaptions: false, hasTranscript: false, audioDescription: null } } };
    expect(rules(doc(video), ctx)).toEqual(["VIDEO_NO_CAPTIONS", "VIDEO_NO_TRANSCRIPT", "VIDEO_NO_VISUAL_DESCRIPTION"]);
  });
  it("accepts a complete video", () => {
    expect(rules(doc(video), { videos: { [ID]: complete } })).toEqual([]);
  });
});

describe("publishing", () => {
  it("is blocked by errors but not by warnings or advice", () => {
    expect(canPublish(checkDocument(doc(image(""))))).toBe(false);
    expect(canPublish(checkDocument(doc(p("Some text.", { textAlign: "justify" }))))).toBe(true);
    expect(canPublish(checkDocument(doc()))).toBe(true);
  });
  it("gives every issue a plain message, a fix and a location", () => {
    const issues = checkDocument(doc(image(""), h(3, "x"), table("tableCell")));
    for (const i of issues) {
      expect(i.message.length).toBeGreaterThan(10);
      expect(i.fix.length).toBeGreaterThan(5);
      expect(Array.isArray(i.location)).toBe(true);
    }
  });
});