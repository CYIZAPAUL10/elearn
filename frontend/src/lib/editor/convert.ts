import { safeHref } from "../lesson/render";
import {
  ALIGNMENTS,
  DEFAULT_FONT_STEP,
  FONT_STEPS,
  HEADING_LEVELS,
  LIMITS,
  MARK_ORDER,
  emptyDoc,
  type StoredDoc,
  type StoredMark,
  type StoredNode,
} from "./format";

type Obj = Record<string, unknown>;

export type ConvertResult = {
  doc: StoredDoc;
  // Things that were changed so the lesson could be saved. Plain language, shown once.
  notes: string[];
  // Things that stop the lesson from being saved until the author fixes them.
  problems: string[];
  // Blank paragraphs are always removed (screen readers announce them). Counted, not announced.
  blankParagraphsRemoved: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const items = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const oneOf = (list: readonly string[], v: unknown): v is string =>
  typeof v === "string" && list.includes(v);

class Run {
  nodes = 0;
  invalidLinks = 0;
  unknownMarks = 0;
  unknownNodes = 0;
  headingsChanged = 0;
  blank = 0;
  problems = new Set<string>();
  count() {
    this.nodes += 1;
  }
}

function marksOf(raw: unknown, run: Run): StoredMark[] | undefined {
  const found = new Map<string, StoredMark>();
  for (const m of items(raw)) {
    if (!isObj(m) || typeof m.type !== "string") continue;
    if (m.type === "bold" || m.type === "italic" || m.type === "underline" || m.type === "code") {
      found.set(m.type, { type: m.type });
    } else if (m.type === "link") {
      const attrs = isObj(m.attrs) ? m.attrs : {};
      const href = safeHref(attrs.href);
      if (href) found.set("link", { type: "link", attrs: { href } });
      else run.invalidLinks += 1;
    } else {
      run.unknownMarks += 1;
    }
  }
  const ordered = MARK_ORDER.map((t) => found.get(t)).filter((m): m is StoredMark => m !== undefined);
  return ordered.length > 0 ? ordered : undefined;
}

function inline(content: unknown, run: Run): StoredNode[] {
  const out: StoredNode[] = [];
  for (const n of items(content)) {
    run.count();
    if (!isObj(n)) continue;
    if (n.type === "hardBreak") {
      out.push({ type: "hardBreak" });
      continue;
    }
    if (n.type === "text") {
      const text = n.text;
      if (typeof text !== "string" || text === "") continue;
      if (text.length > LIMITS.maxText) {
        run.problems.add("One piece of text is too long. Split it into paragraphs.");
      }
      const marks = marksOf(n.marks, run);
      out.push(marks ? { type: "text", text, marks } : { type: "text", text });
      continue;
    }
    run.unknownNodes += 1;
  }
  return out;
}

function paragraph(raw: Obj, run: Run): StoredNode {
  run.count();
  const attrs = isObj(raw.attrs) ? raw.attrs : {};
  const kept: Record<string, unknown> = {};
  // Left alignment and the 16 point size are the defaults, so they are not stored.
  if (oneOf(ALIGNMENTS, attrs.textAlign) && attrs.textAlign !== "left") kept.textAlign = attrs.textAlign;
  if (oneOf(FONT_STEPS, attrs.fontSize) && attrs.fontSize !== DEFAULT_FONT_STEP) {
    kept.fontSize = attrs.fontSize;
  }
  const out: StoredNode = { type: "paragraph" };
  if (Object.keys(kept).length > 0) out.attrs = kept;
  const content = inline(raw.content, run);
  if (content.length > 0) out.content = content;
  return out;
}

const isBlank = (p: StoredNode) =>
  !(p.content ?? []).some((n) => n.type === "text" && (n.text ?? "").trim() !== "");

function heading(raw: Obj, run: Run): StoredNode {
  const level = isObj(raw.attrs) ? raw.attrs.level : undefined;
  if (typeof level !== "number" || !(HEADING_LEVELS as readonly number[]).includes(level)) {
    run.headingsChanged += 1;
    return paragraph(raw, run);
  }
  run.count();
  const out: StoredNode = { type: "heading", attrs: { level } };
  const content = inline(raw.content, run);
  if (content.length > 0) out.content = content;
  return out;
}

function listBlock(raw: Obj, run: Run, depth: number): StoredNode | null {
  run.count();
  if (depth > LIMITS.maxListDepth) {
    run.problems.add(
      `Lists can be nested at most ${LIMITS.maxListDepth} levels deep. Reduce the indentation.`,
    );
    return null;
  }
  const out: StoredNode[] = [];
  for (const entry of items(raw.content)) {
    if (!isObj(entry) || entry.type !== "listItem") continue;
    run.count();
    const children: StoredNode[] = [];
    for (const child of items(entry.content)) {
      if (!isObj(child)) continue;
      if (child.type === "paragraph") {
        // Blank paragraphs stay here: a list item must have one.
        children.push(paragraph(child, run));
      } else if ((child.type === "bulletList" || child.type === "orderedList") && children.length > 0) {
        const nested = listBlock(child, run, depth + 1);
        if (nested) children.push(nested);
      } else {
        run.unknownNodes += 1;
      }
    }
    if (children.length > 0) out.push({ type: "listItem", content: children });
  }
  if (out.length === 0) return null;
  // The start number is not stored: learners always see lists starting at 1.
  return { type: raw.type === "orderedList" ? "orderedList" : "bulletList", content: out };
}

function quote(raw: Obj, run: Run): StoredNode | null {
  run.count();
  const paras: StoredNode[] = [];
  for (const c of items(raw.content)) {
    if (!isObj(c)) continue;
    if (c.type === "paragraph") {
      const p = paragraph(c, run);
      if (isBlank(p)) run.blank += 1;
      else paras.push(p);
    } else {
      run.unknownNodes += 1;
    }
  }
  if (paras.length === 0) return null;
  return { type: raw.type === "callout" ? "callout" : "blockquote", content: paras };
}

function tableBlock(raw: Obj, run: Run): StoredNode | null {
  run.count();
  const rows = items(raw.content).filter(isObj).filter((r) => r.type === "tableRow");
  if (rows.length === 0) return null;
  if (rows.length > LIMITS.maxTableRows) {
    run.problems.add(`Tables can have at most ${LIMITS.maxTableRows} rows.`);
  }
  const outRows: StoredNode[] = [];
  for (const row of rows) {
    run.count();
    const cells = items(row.content)
      .filter(isObj)
      .filter((c) => c.type === "tableCell" || c.type === "tableHeader");
    if (cells.length === 0) continue;
    if (cells.length > LIMITS.maxTableCols) {
      run.problems.add(`Tables can have at most ${LIMITS.maxTableCols} columns.`);
    }
    const outCells: StoredNode[] = [];
    for (const cell of cells) {
      run.count();
      const attrs = isObj(cell.attrs) ? cell.attrs : {};
      if (
        (typeof attrs.colspan === "number" && attrs.colspan > 1) ||
        (typeof attrs.rowspan === "number" && attrs.rowspan > 1)
      ) {
        run.problems.add("Merged table cells are not supported. Split them back into single cells.");
      }
      const paras = items(cell.content)
        .filter(isObj)
        .filter((p) => p.type === "paragraph")
        .map((p) => paragraph(p, run));
      outCells.push({
        type: cell.type === "tableHeader" ? "tableHeader" : "tableCell",
        // A cell must hold a paragraph, so an empty cell keeps one.
        content: paras.length > 0 ? paras : [{ type: "paragraph" }],
      });
    }
    outRows.push({ type: "tableRow", content: outCells });
  }
  return outRows.length > 0 ? { type: "table", content: outRows } : null;
}

function imageNode(raw: Obj, run: Run): StoredNode | null {
  run.count();
  const attrs = isObj(raw.attrs) ? raw.attrs : {};
  if (typeof attrs.assetId !== "string" || !UUID.test(attrs.assetId)) {
    run.unknownNodes += 1;
    return null;
  }
  const alt = typeof attrs.alt === "string" ? attrs.alt.trim().slice(0, 500) : "";
  return {
    type: "image",
    attrs: { assetId: attrs.assetId, alt, decorative: attrs.decorative === true },
  };
}

function videoNode(raw: Obj, run: Run): StoredNode | null {
  run.count();
  const attrs = isObj(raw.attrs) ? raw.attrs : {};
  if (typeof attrs.videoId !== "string" || !UUID.test(attrs.videoId)) {
    run.unknownNodes += 1;
    return null;
  }
  return { type: "video", attrs: { videoId: attrs.videoId } };
}

function topLevel(raw: Obj, run: Run): StoredNode | null {
  switch (raw.type) {
    case "paragraph": {
      const p = paragraph(raw, run);
      if (isBlank(p)) {
        run.blank += 1;
        return null;
      }
      return p;
    }
    case "heading": {
      const h = heading(raw, run);
      if (h.type === "paragraph" && isBlank(h)) {
        run.blank += 1;
        return null;
      }
      return h;
    }
    case "bulletList":
    case "orderedList":
      return listBlock(raw, run, 1);
    case "blockquote":
    case "callout":
      return quote(raw, run);
    case "table":
      return tableBlock(raw, run);
    case "image":
      return imageNode(raw, run);
    case "video":
      return videoNode(raw, run);
    default:
      run.unknownNodes += 1;
      return null;
  }
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// Turns what the editor holds into what the server stores: only allowed content,
// only known attributes, links normalised, marks in a fixed order. The result is
// unchanged when the server checks it again.
export function toStoredDoc(input: unknown): ConvertResult {
  const run = new Run();
  if (!isObj(input) || input.type !== "doc") {
    return {
      doc: emptyDoc(),
      notes: [],
      problems: ["The lesson content could not be read."],
      blankParagraphsRemoved: 0,
    };
  }

  const content: StoredNode[] = [];
  for (const raw of items(input.content)) {
    if (!isObj(raw)) continue;
    const node = topLevel(raw, run);
    if (node) content.push(node);
  }
  const doc: StoredDoc = { type: "doc", content };

  if (run.nodes > LIMITS.maxNodes || JSON.stringify(doc).length > LIMITS.maxJsonChars) {
    run.problems.add("This lesson is too long. Split it into two lessons.");
  }

  const notes: string[] = [];
  if (run.invalidLinks > 0) {
    notes.push(
      `${plural(run.invalidLinks, "link was", "links were")} removed because the address is not allowed. Links must start with http://, https:// or mailto:.`,
    );
  }
  if (run.unknownMarks > 0) {
    notes.push(
      `${plural(run.unknownMarks, "piece of unsupported formatting was", "pieces of unsupported formatting were")} removed.`,
    );
  }
  if (run.unknownNodes > 0) {
    notes.push(
      `${plural(run.unknownNodes, "unsupported element was", "unsupported elements were")} removed.`,
    );
  }
  if (run.headingsChanged > 0) {
    notes.push(
      `${plural(run.headingsChanged, "heading was", "headings were")} changed to normal text, because only heading levels 2, 3 and 4 are allowed.`,
    );
  }

  return { doc, notes, problems: [...run.problems], blankParagraphsRemoved: run.blank };
}

// What the editor opens with. An empty lesson becomes one empty paragraph,
// because an editing area needs somewhere to put the cursor.
export function toEditorDoc(stored: unknown): StoredDoc {
  if (!isObj(stored) || stored.type !== "doc" || !Array.isArray(stored.content)) {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }
  const copy = JSON.parse(JSON.stringify(stored)) as StoredDoc;
  if (copy.content.length === 0) copy.content = [{ type: "paragraph" }];
  return copy;
}

// The database may reorder the keys of an object, so comparisons ignore key order.
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (isObj(v)) {
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, canonical(v[k])]),
    );
  }
  return v;
}

export const contentKey = (doc: unknown): string => JSON.stringify(canonical(doc));
export const sameContent = (a: unknown, b: unknown): boolean => contentKey(a) === contentKey(b);