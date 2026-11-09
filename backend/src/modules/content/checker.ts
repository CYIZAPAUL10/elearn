import type {
  Block,
  Doc,
  Inline,
  List,
  Paragraph,
  TextNode,
} from "./schema";

// error: blocks publishing. warning: the instructor must acknowledge it.
// advisory: guidance only.
export type Severity = "error" | "warning" | "advisory";

export type Issue = {
  rule: string;
  severity: Severity;
  location: number[]; // index path into the document; [] means the whole lesson
  message: string; // plain language, no standards jargon
  fix: string;
};

export type VideoInfo = {
  hasCaptions: boolean;
  hasTranscript: boolean;
  // null = the instructor has not yet said whether the video shows anything
  // that is not also spoken
  audioDescription: "provided" | "text_alternative" | "not_needed" | null;
};
export type CheckContext = { videos: Record<string, VideoInfo | undefined> };

export const LONG_PARAGRAPH_WORDS = 120;
export const LESSON_WORDS = 800;
export const TARGET_GRADE = 9;

type Add = (
  rule: string,
  severity: Severity,
  location: number[],
  message: string,
  fix: string,
) => void;

const VAGUE_LINK_TEXT = new Set([
  "click here", "here", "read more", "more", "link", "this link", "learn more",
  "click", "more info", "more information", "this page", "details",
]);
const FILENAME_ALT =
  /\.(jpe?g|png|gif|webp|svg|bmp|heic|tiff?)$|^(img|dsc|image|photo|picture|screenshot)[\s_-]?\d+/i;

export function canPublish(issues: Issue[]): boolean {
  return !issues.some((i) => i.severity === "error");
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function inlineText(content?: Inline[]): string {
  if (!content) return "";
  return content.map((n) => (n.type === "text" ? n.text : " ")).join("");
}

function listText(list: List, lines: string[]) {
  for (const item of list.content) {
    for (const child of item.content) {
      if (child.type === "paragraph") {
        const t = inlineText(child.content).trim();
        if (t) lines.push(t);
      } else {
        listText(child, lines);
      }
    }
  }
}

export function documentText(doc: Doc): string {
  const lines: string[] = [];
  const push = (content?: Inline[]) => {
    const t = inlineText(content).trim();
    if (t) lines.push(t);
  };
  for (const b of doc.content) {
    switch (b.type) {
      case "paragraph":
      case "heading":
        push(b.content);
        break;
      case "bulletList":
      case "orderedList":
        listText(b, lines);
        break;
      case "blockquote":
      case "callout":
        b.content.forEach((p) => push(p.content));
        break;
      case "table":
        b.content.forEach((r) => r.content.forEach((c) => c.content.forEach((p) => push(p.content))));
        break;
      default:
        break;
    }
  }
  return lines.join("\n");
}

function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  const stripped = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = stripped.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

// Flesch-Kincaid grade level. Rough, so only ever advice.
export function readingGrade(text: string): number {
  const words = text.match(/[A-Za-z']+/g) ?? [];
  if (words.length === 0) return 0;
  const sentences = Math.max(
    1,
    text.split(/[.!?]+(?:\s|$)|\n/).filter((s) => /[A-Za-z]/.test(s)).length,
  );
  const syl = words.reduce((sum, w) => sum + syllables(w), 0);
  return 0.39 * (words.length / sentences) + 11.8 * (syl / words.length) - 15.59;
}

function linkHref(n: TextNode): string | null {
  for (const m of n.marks ?? []) if (m.type === "link") return m.attrs.href;
  return null;
}

// Link text can be split across formatting ("read " + bold "more"), so
// neighbouring pieces with the same address are joined before they are judged.
function linkRuns(content: Inline[]): { href: string; text: string }[] {
  const runs: { href: string; text: string }[] = [];
  let current: { href: string; text: string } | null = null;
  for (const n of content) {
    const href = n.type === "text" ? linkHref(n) : null;
    if (n.type === "text" && href) {
      if (current && current.href === href) {
        current.text += n.text;
      } else {
        current = { href, text: n.text };
        runs.push(current);
      }
    } else {
      current = null;
    }
  }
  return runs;
}

function isVagueLinkText(text: string, href: string): boolean {
  const t = text.trim().toLowerCase().replace(/[.!:]+$/g, "");
  if (VAGUE_LINK_TEXT.has(t)) return true;
  if (/^(https?:\/\/|www\.)\S+$/i.test(t)) return true;
  return t === href.toLowerCase();
}

function checkInline(content: Inline[] | undefined, loc: number[], add: Add) {
  if (!content) return;

  const underlinedNonLink = content.some(
    (n) =>
      n.type === "text" &&
      (n.marks ?? []).some((m) => m.type === "underline") &&
      linkHref(n) === null,
  );
  if (underlinedNonLink) {
    add(
      "UNDERLINE_NOT_LINK",
      "warning",
      loc,
      "Some text is underlined but is not a link. People expect underlined text to be a link.",
      "Remove the underline, or use bold or italic for emphasis.",
    );
  }

  for (const run of linkRuns(content)) {
    if (isVagueLinkText(run.text, run.href)) {
      add(
        "LINK_TEXT_NOT_DESCRIPTIVE",
        "error",
        loc,
        `The link "${run.text.trim()}" does not say where it goes. Screen reader users often hear a list of links with no surrounding text.`,
        'Write link text that describes the destination, for example "Download the course timetable".',
      );
    }
  }
}

function checkParagraph(p: Paragraph, loc: number[], add: Add) {
  const text = inlineText(p.content).trim();
  if (p.attrs?.textAlign === "justify" && text) {
    add(
      "JUSTIFIED_TEXT",
      "warning",
      loc,
      "This text is justified. Justified text leaves uneven gaps between words, which is hard to read, especially for people with dyslexia.",
      "Change the alignment to left.",
    );
  }
  const words = countWords(text);
  if (words > LONG_PARAGRAPH_WORDS) {
    add(
      "LONG_PARAGRAPH",
      "warning",
      loc,
      `This paragraph has ${words} words. Shorter paragraphs are easier to read and to move around in.`,
      "Split it into smaller paragraphs.",
    );
  }
  checkInline(p.content, loc, add);
}

function checkList(list: List, loc: number[], add: Add) {
  list.content.forEach((item, j) => {
    item.content.forEach((child, k) => {
      const here = [...loc, j, k];
      if (child.type === "paragraph") checkParagraph(child, here, add);
      else checkList(child, here, add);
    });
  });
}

function checkBlock(block: Block, i: number, state: { prevLevel: number }, ctx: CheckContext, add: Add) {
  const loc = [i];
  switch (block.type) {
    case "heading": {
      const level = block.attrs.level;
      if (inlineText(block.content).trim() === "") {
        add("HEADING_EMPTY", "error", loc, "This heading is empty.", "Type the heading text, or change it to a normal paragraph.");
      }
      if (level > state.prevLevel + 1) {
        const message =
          state.prevLevel === 1
            ? `This is a Heading ${level}, but the first heading in a lesson should be Heading 2. Headings help screen reader users move through a lesson, and skipped levels make the structure confusing.`
            : `This is a Heading ${level}, but the heading before it was Heading ${state.prevLevel}. Headings should go down one level at a time.`;
        add("HEADING_SKIPPED_LEVEL", "error", loc, message, `Change it to Heading ${state.prevLevel + 1}.`);
      }
      state.prevLevel = level;
      checkInline(block.content, loc, add);
      return;
    }
    case "paragraph":
      checkParagraph(block, loc, add);
      return;
    case "bulletList":
    case "orderedList":
      checkList(block, loc, add);
      return;
    case "blockquote":
    case "callout":
      block.content.forEach((p, j) => checkParagraph(p, [i, j], add));
      return;
    case "table": {
      const first = block.content[0];
      if (!first || first.content.some((c) => c.type !== "tableHeader")) {
        add(
          "TABLE_NO_HEADER_ROW",
          "error",
          loc,
          "This table has no header row. Screen readers use the header row to tell people what each column means.",
          "Turn the first row into a header row.",
        );
      }
      block.content.forEach((row, r) =>
        row.content.forEach((cell, c) =>
          cell.content.forEach((p, k) => checkParagraph(p, [i, r, c, k], add)),
        ),
      );
      return;
    }
    case "image": {
      const { alt, decorative } = block.attrs;
      if (!decorative && alt === "") {
        add(
          "IMAGE_NO_ALT",
          "error",
          loc,
          "This image has no description. People who cannot see it will not know what it shows.",
          "Describe what the image shows, or mark it as decorative if it adds no information.",
        );
      } else if (!decorative) {
        if (FILENAME_ALT.test(alt)) {
          add("ALT_LOOKS_LIKE_FILENAME", "warning", loc, `The image description "${alt}" looks like a file name, not a description.`, "Describe what the image shows.");
        }
        if (alt.length > 150) {
          add("ALT_TOO_LONG", "advisory", loc, "This image description is long. Short descriptions are quicker to listen to.", "Keep it to one or two sentences, and put longer explanations in the text.");
        }
      }
      return;
    }
    case "video": {
      const info = ctx.videos[block.attrs.videoId];
      if (!info) {
        add("VIDEO_NOT_FOUND", "error", loc, "This video could not be found. It may have been deleted.", "Remove it and add the video again.");
        return;
      }
      if (!info.hasCaptions) {
        add("VIDEO_NO_CAPTIONS", "error", loc, "This video has no captions. Deaf and hard of hearing learners will miss what is said.", "Upload a caption file or write the captions in the caption editor.");
      }
      if (!info.hasTranscript) {
        add("VIDEO_NO_TRANSCRIPT", "error", loc, "This video has no transcript. A transcript lets people read the video at their own pace.", "Add a transcript.");
      }
      if (info.audioDescription === null) {
        add("VIDEO_NO_VISUAL_DESCRIPTION", "error", loc, "Please say whether this video shows anything that is not also spoken, such as a chart or a demonstration. Blind learners will miss it otherwise.", "Add a text description of what is shown, or confirm that nothing important is only visual.");
      }
      return;
    }
  }
}

export function checkDocument(doc: Doc, ctx: CheckContext = { videos: {} }): Issue[] {
  const issues: Issue[] = [];
  const add: Add = (rule, severity, location, message, fix) => {
    issues.push({ rule, severity, location, message, fix });
  };

  // The lesson title is Heading 1, so the first heading in the body is Heading 2.
  const state = { prevLevel: 1 };
  doc.content.forEach((block, i) => checkBlock(block, i, state, ctx, add));

  const text = documentText(doc);
  const words = countWords(text);
  if (words > LESSON_WORDS) {
    add("LESSON_TOO_LONG", "advisory", [], `This lesson has ${words} words. Lessons under ${LESSON_WORDS} words are easier to follow.`, "Consider splitting it into two lessons.");
  }
  if (words >= 30) {
    const grade = readingGrade(text);
    if (grade > TARGET_GRADE) {
      add("READING_LEVEL", "advisory", [], `The text reads at about grade ${Math.round(grade)}. Aim for grade ${TARGET_GRADE} or below so more people can follow it.`, "Use shorter sentences and simpler words where you can.");
    }
  }
  return issues;
}