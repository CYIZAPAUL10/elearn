// What a lesson may contain. This is the single definition of the lesson
// format: the server refuses anything else (security gate area 4), and the
// accessibility checker and the learner renderer work on exactly these types.
export const MAX_NODES = 5000;
export const MAX_JSON_CHARS = 500_000;
export const MAX_TEXT = 20_000;
export const MAX_LIST_DEPTH = 4;
export const MAX_TABLE_ROWS = 100;
export const MAX_TABLE_COLS = 20;
const MAX_ALT = 500;

export type TextAlign = "left" | "center" | "right" | "justify";
export type FontStep = "12" | "14" | "16" | "18" | "20" | "24"; // pt equivalents
export type SimpleMark = "bold" | "italic" | "underline" | "code";



export type TextMark =
  | { type: SimpleMark }
  | { type: "link"; attrs: { href: string } };
export type TextNode = { type: "text"; text: string; marks?: TextMark[] };
export type HardBreak = { type: "hardBreak" };
export type Inline = TextNode | HardBreak;

export type Paragraph = {
  type: "paragraph";
  attrs?: { textAlign?: TextAlign; fontSize?: FontStep };
  content?: Inline[];
};
export type Heading = {
  type: "heading";
  attrs: { level: 2 | 3 | 4 }; // level 1 is the lesson title
  content?: Inline[];
};
export type ListItem = { type: "listItem"; content: (Paragraph | List)[] };
export type List = { type: "bulletList" | "orderedList"; content: ListItem[] };
export type Blockquote = { type: "blockquote"; content: Paragraph[] };
export type Callout = { type: "callout"; content: Paragraph[] };
export type TableCell = {
  type: "tableCell" | "tableHeader";
  content: Paragraph[];
};
export type TableRow = { type: "tableRow"; content: TableCell[] };
export type Table = { type: "table"; content: TableRow[] };
export type ImageNode = {
  type: "image";
  attrs: { assetId: string; alt: string; decorative: boolean };
};
export type VideoNode = { type: "video"; attrs: { videoId: string } };

export type Block =
  | Paragraph
  | Heading
  | List
  | Blockquote
  | Callout
  | Table
  | ImageNode
  | VideoNode;
export type Doc = { type: "doc"; content: Block[] };

export type ValidationIssue = { path: string; message: string };
export type ValidationResult =
  | { ok: true; doc: Doc }
  | { ok: false; errors: ValidationIssue[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);
const SIMPLE_MARKS = new Set<string>(["bold", "italic", "underline", "code"]);
const ALIGNS: readonly TextAlign[] = ["left", "center", "right", "justify"];
const STEPS: readonly FontStep[] = ["12", "14", "16", "18", "20", "24"];

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function oneOf<T extends string>(list: readonly T[], v: unknown): v is T {
  return typeof v === "string" && (list as readonly string[]).includes(v);
}

function isLevel(v: unknown): v is 2 | 3 | 4 {
  return v === 2 || v === 3 || v === 4;
}

// Only absolute http, https and mailto links. Returns the normalised address.
export function safeHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (raw.length === 0 || raw.length > 2000) return null;
  try {
    const url = new URL(raw);
    return LINK_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

class Walker {
  errors: ValidationIssue[] = [];
  private nodes = 0;

  fail(path: string, message: string) {
    if (this.errors.length < 25) this.errors.push({ path, message });
  }

  count(path: string): boolean {
    this.nodes += 1;
    if (this.nodes === MAX_NODES + 1) {
      this.fail(path, "The lesson has too many elements. Split it into two lessons.");
    }
    return this.nodes <= MAX_NODES;
  }
}

function parseMarks(v: unknown, path: string, w: Walker): TextMark[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v)) {
    w.fail(path, "Formatting must be a list.");
    return undefined;
  }
  const out: TextMark[] = [];
  v.forEach((m, i) => {
    const p = `${path}[${i}]`;
    if (!isObj(m)) {
      w.fail(p, "Invalid formatting.");
      return;
    }
    const kind: unknown = m.type;
    if (typeof kind !== "string") {
      w.fail(p, "Invalid formatting.");
      return;
    }
    if (SIMPLE_MARKS.has(kind)) {
      if (!out.some((x) => x.type === kind)) out.push({ type: kind as SimpleMark });
    } else if (kind === "link") {
      const attrs = isObj(m.attrs) ? m.attrs : {};
      const href = safeHref(attrs.href);
      if (!href) {
        w.fail(p, "Links must start with http://, https:// or mailto:.");
        return;
      }
      out.push({ type: "link", attrs: { href } });
    } else {
      w.fail(p, `The formatting "${kind}" is not allowed.`);
    }
  });
  return out.length > 0 ? out : undefined;
}

function parseInline(v: unknown, path: string, w: Walker): Inline | null {
  if (!w.count(path)) return null;
  if (!isObj(v)) {
    w.fail(path, "Invalid content.");
    return null;
  }
  if (v.type === "hardBreak") return { type: "hardBreak" };
  if (v.type === "text") {
    const text = v.text;
    if (typeof text !== "string" || text.length === 0) {
      w.fail(path, "Text cannot be empty.");
      return null;
    }
    if (text.length > MAX_TEXT) {
      w.fail(path, "This piece of text is too long.");
      return null;
    }
    const marks = parseMarks(v.marks, `${path}.marks`, w);
    return marks ? { type: "text", text, marks } : { type: "text", text };
  }
  w.fail(path, `"${String(v.type)}" is not allowed inside text.`);
  return null;
}

function parseInlineList(v: unknown, path: string, w: Walker): Inline[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v)) {
    w.fail(path, "Content must be a list.");
    return undefined;
  }
  const out: Inline[] = [];
  v.forEach((item, i) => {
    const node = parseInline(item, `${path}[${i}]`, w);
    if (node) out.push(node);
  });
  return out;
}

function parseParagraph(
  v: Record<string, unknown>,
  path: string,
  w: Walker,
): Paragraph | null {
  if (!w.count(path)) return null;
  const attrs = isObj(v.attrs) ? v.attrs : {};
  const out: Paragraph = { type: "paragraph" };
  const kept: NonNullable<Paragraph["attrs"]> = {};

  const align = attrs.textAlign;
  if (align !== undefined && align !== null) {
    if (!oneOf(ALIGNS, align)) {
      w.fail(`${path}.attrs.textAlign`, "Alignment must be left, center, right or justify.");
    } else if (align !== "left") {
      kept.textAlign = align; // left is the default, so it is not stored
    }
  }
  const size = attrs.fontSize;
  if (size !== undefined && size !== null) {
    if (!oneOf(STEPS, size)) {
      w.fail(`${path}.attrs.fontSize`, "Text size must be 12, 14, 16, 18, 20 or 24.");
    } else if (size !== "16") {
      kept.fontSize = size; // 16 is the default
    }
  }
  if (Object.keys(kept).length > 0) out.attrs = kept;

  const content = parseInlineList(v.content, `${path}.content`, w);
  if (content && content.length > 0) out.content = content;
  return out;
}

function parseParagraphs(v: unknown, path: string, w: Walker): Paragraph[] | null {
  if (!Array.isArray(v) || v.length === 0) {
    w.fail(path, "This element cannot be empty.");
    return null;
  }
  const out: Paragraph[] = [];
  v.forEach((raw, i) => {
    const p = `${path}[${i}]`;
    if (!isObj(raw) || raw.type !== "paragraph") {
      w.fail(p, "Only paragraphs are allowed here.");
      return;
    }
    const para = parseParagraph(raw, p, w);
    if (para) out.push(para);
  });
  return out;
}

function parseHeading(
  v: Record<string, unknown>,
  path: string,
  w: Walker,
): Heading | null {
  if (!w.count(path)) return null;
  const level = isObj(v.attrs) ? v.attrs.level : undefined;
  if (!isLevel(level)) {
    w.fail(
      `${path}.attrs.level`,
      "Headings must be level 2, 3 or 4. Level 1 is the lesson title.",
    );
    return null;
  }
  const out: Heading = { type: "heading", attrs: { level } };
  const content = parseInlineList(v.content, `${path}.content`, w);
  if (content && content.length > 0) out.content = content;
  return out;
}

function parseList(
  v: Record<string, unknown>,
  path: string,
  w: Walker,
  depth: number,
): List | null {
  if (!w.count(path)) return null;
  if (depth > MAX_LIST_DEPTH) {
    w.fail(path, `Lists can be nested at most ${MAX_LIST_DEPTH} levels deep.`);
    return null;
  }
  if (!Array.isArray(v.content) || v.content.length === 0) {
    w.fail(path, "A list needs at least one item.");
    return null;
  }
  const items: ListItem[] = [];
  v.content.forEach((raw, i) => {
    const p = `${path}.content[${i}]`;
    if (!isObj(raw) || raw.type !== "listItem") {
      w.fail(p, "A list can only contain list items.");
      return;
    }
    if (!w.count(p)) return;
    if (!Array.isArray(raw.content) || raw.content.length === 0) {
      w.fail(p, "A list item cannot be empty.");
      return;
    }
    const children: (Paragraph | List)[] = [];
    raw.content.forEach((child, j) => {
      const cp = `${p}.content[${j}]`;
      if (!isObj(child)) {
        w.fail(cp, "Invalid content.");
        return;
      }
      if (child.type === "paragraph") {
        if (j > 0 && children.length === 0) return;
        const para = parseParagraph(child, cp, w);
        if (para) children.push(para);
      } else if (j > 0 && (child.type === "bulletList" || child.type === "orderedList")) {
        const nested = parseList(child, cp, w, depth + 1);
        if (nested) children.push(nested);
      } else {
        w.fail(cp, "A list item can only contain text and nested lists.");
      }
    });
    items.push({ type: "listItem", content: children });
  });
  return { type: v.type === "orderedList" ? "orderedList" : "bulletList", content: items };
}

function parseQuoteLike(
  v: Record<string, unknown>,
  path: string,
  w: Walker,
): Blockquote | Callout | null {
  if (!w.count(path)) return null;
  const content = parseParagraphs(v.content, `${path}.content`, w);
  if (!content) return null;
  return v.type === "callout"
    ? { type: "callout", content }
    : { type: "blockquote", content };
}

function parseTable(
  v: Record<string, unknown>,
  path: string,
  w: Walker,
): Table | null {
  if (!w.count(path)) return null;
  if (!Array.isArray(v.content) || v.content.length === 0) {
    w.fail(path, "A table needs at least one row.");
    return null;
  }
  if (v.content.length > MAX_TABLE_ROWS) {
    w.fail(path, `A table can have at most ${MAX_TABLE_ROWS} rows.`);
    return null;
  }
  const rows: TableRow[] = [];
  v.content.forEach((row, r) => {
    const rp = `${path}.content[${r}]`;
    if (!isObj(row) || row.type !== "tableRow") {
      w.fail(rp, "A table can only contain rows.");
      return;
    }
    if (!w.count(rp)) return;
    if (!Array.isArray(row.content) || row.content.length === 0) {
      w.fail(rp, "A table row cannot be empty.");
      return;
    }
    if (row.content.length > MAX_TABLE_COLS) {
      w.fail(rp, `A table can have at most ${MAX_TABLE_COLS} columns.`);
      return;
    }
    const cells: TableCell[] = [];
    row.content.forEach((cell, c) => {
      const cp = `${rp}.content[${c}]`;
      if (!isObj(cell) || (cell.type !== "tableCell" && cell.type !== "tableHeader")) {
        w.fail(cp, "A row can only contain cells.");
        return;
      }
      if (!w.count(cp)) return;
      const content = parseParagraphs(cell.content, `${cp}.content`, w);
      if (!content) return;
      cells.push({ type: cell.type === "tableHeader" ? "tableHeader" : "tableCell", content });
    });
    rows.push({ type: "tableRow", content: cells });
  });
  return { type: "table", content: rows };
}

function parseImage(
  v: Record<string, unknown>,
  path: string,
  w: Walker,
): ImageNode | null {
  if (!w.count(path)) return null;
  const attrs = isObj(v.attrs) ? v.attrs : {};
  const assetId = attrs.assetId;
  if (typeof assetId !== "string" || !UUID.test(assetId)) {
    w.fail(`${path}.attrs.assetId`, "The image is not linked to an uploaded file.");
    return null;
  }
  let alt = "";
  if (attrs.alt !== undefined && attrs.alt !== null) {
    if (typeof attrs.alt !== "string" || attrs.alt.length > MAX_ALT) {
      w.fail(`${path}.attrs.alt`, `The description must be text of at most ${MAX_ALT} characters.`);
      return null;
    }
    alt = attrs.alt.trim();
  }
  return { type: "image", attrs: { assetId, alt, decorative: attrs.decorative === true } };
}

function parseVideo(
  v: Record<string, unknown>,
  path: string,
  w: Walker,
): VideoNode | null {
  if (!w.count(path)) return null;
  const videoId = isObj(v.attrs) ? v.attrs.videoId : undefined;
  if (typeof videoId !== "string" || !UUID.test(videoId)) {
    w.fail(`${path}.attrs.videoId`, "The video is not linked to an uploaded file.");
    return null;
  }
  return { type: "video", attrs: { videoId } };
}

function parseBlock(v: unknown, path: string, w: Walker): Block | null {
  if (!isObj(v) || typeof v.type !== "string") {
    w.fail(path, "Invalid content.");
    return null;
  }
  switch (v.type) {
    case "paragraph":
      return parseParagraph(v, path, w);
    case "heading":
      return parseHeading(v, path, w);
    case "bulletList":
    case "orderedList":
      return parseList(v, path, w, 1);
    case "blockquote":
    case "callout":
      return parseQuoteLike(v, path, w);
    case "table":
      return parseTable(v, path, w);
    case "image":
      return parseImage(v, path, w);
    case "video":
      return parseVideo(v, path, w);
    default:
      w.fail(path, `"${v.type}" is not allowed in a lesson.`);
      return null;
  }
}

// Strict about what is allowed, quiet about what is merely incomplete: a draft
// may have an image without a description. The publish gate catches those.
// Unknown attributes (classes, styles, anything else) are dropped, never stored.
export function validateDocument(input: unknown): ValidationResult {
  if (!isObj(input) || input.type !== "doc" || !Array.isArray(input.content)) {
    return { ok: false, errors: [{ path: "", message: "The lesson content is not a valid document." }] };
  }
  let tooBig = false;
  try {
    tooBig = JSON.stringify(input).length > MAX_JSON_CHARS;
  } catch {
    tooBig = true;
  }
  if (tooBig) {
    return { ok: false, errors: [{ path: "", message: "The lesson is too large. Split it into two lessons." }] };
  }

  const w = new Walker();
  const blocks: Block[] = [];
  input.content.forEach((raw, i) => {
    const block = parseBlock(raw, `content[${i}]`, w);
    if (block) blocks.push(block);
  });
  if (w.errors.length > 0) return { ok: false, errors: w.errors };
  return { ok: true, doc: { type: "doc", content: blocks } };
}