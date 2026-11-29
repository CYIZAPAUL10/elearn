import { createElement as h, Fragment, type ReactNode } from "react";

// Renders a PUBLISHED lesson document. The server already checked it when it
// was saved and published, but this code treats it as untrusted anyway:
// unknown node types and marks are dropped, links are limited to http, https
// and mailto, attributes come only from fixed lists, and nothing is ever
// output as raw HTML or as a style attribute (the CSP would block that).

export type RenderOptions = {
  // Turns an uploaded image id into an address, or null when it is not available.
  imageUrl?: (assetId: string) => string | null;
    // Supplies the player for a video id, or null when it is not available.
  renderVideo?: (videoId: string) => ReactNode | null;
};

type Obj = Record<string, unknown>;
type Ctx = { nodes: number; tables: number; options: RenderOptions };

const MAX_NODES = 5000;
const MAX_DEPTH = 8;
const LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);
const ALIGNS = new Set(["center", "right", "justify"]); // left is the default
const SIZES = new Set(["12", "14", "18", "20", "24"]); // 16 is the default
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function take(ctx: Ctx): boolean {
  ctx.nodes += 1;
  return ctx.nodes <= MAX_NODES;
}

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

function safeMediaUrl(value: string | null): string | null {
  if (!value) return null;
  for (const ch of value) {
    if (ch === "\\" || ch.charCodeAt(0) < 32) return null;
  }
  if (value.startsWith("//")) return null;
  if (value.startsWith("/")) return value;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function hasText(content: unknown): boolean {
  return list(content).some(
    (n) => isObj(n) && n.type === "text" && typeof n.text === "string" && n.text.trim() !== "",
  );
}

function textNode(node: Obj, key: number): ReactNode {
  const text = node.text;
  if (typeof text !== "string" || text === "") return null;
  const marks = list(node.marks).filter(isObj);
  const has = (type: string) => marks.some((m) => m.type === type);

  let el: ReactNode = text;
  if (has("code")) el = h("code", null, el);
  if (has("bold")) el = h("strong", null, el);
  if (has("italic")) el = h("em", null, el);
  if (has("underline")) el = h("u", null, el);
  const link = marks.find((m) => m.type === "link");
  if (link) {
    const attrs = isObj(link.attrs) ? link.attrs : {};
    const href = safeHref(attrs.href);
    // No target attribute: opening new windows is a surprise for screen reader users.
    if (href) el = h("a", { href, rel: "noopener noreferrer" }, el);
  }
  return h(Fragment, { key }, el);
}

function inline(content: unknown, ctx: Ctx): ReactNode[] {
  const out: ReactNode[] = [];
  list(content).forEach((n, i) => {
    if (!isObj(n) || !take(ctx)) return;
    if (n.type === "text") out.push(textNode(n, i));
    else if (n.type === "hardBreak") out.push(h("br", { key: i }));
  });
  return out;
}

function paragraph(node: Obj, ctx: Ctx, key: number): ReactNode {
  if (!take(ctx) || !hasText(node.content)) return null;
  const attrs = isObj(node.attrs) ? node.attrs : {};
  const classes: string[] = [];
  if (typeof attrs.textAlign === "string" && ALIGNS.has(attrs.textAlign)) {
    classes.push(`lesson-align-${attrs.textAlign}`);
  }
  if (typeof attrs.fontSize === "string" && SIZES.has(attrs.fontSize)) {
    classes.push(`lesson-size-${attrs.fontSize}`);
  }
  return h(
    "p",
    { key, className: classes.length > 0 ? classes.join(" ") : undefined },
    ...inline(node.content, ctx),
  );
}

function heading(node: Obj, ctx: Ctx, key: number): ReactNode {
  const level = isObj(node.attrs) ? node.attrs.level : undefined;
  if (level !== 2 && level !== 3 && level !== 4) return null; // level 1 is the lesson title
  if (!take(ctx) || !hasText(node.content)) return null;
  return h(`h${level}`, { key }, ...inline(node.content, ctx));
}

function listItem(item: Obj, ctx: Ctx, depth: number, key: number): ReactNode {
  if (!take(ctx)) return null;
  const children: ReactNode[] = [];
  list(item.content).forEach((c, i) => {
    if (!isObj(c)) return;
    if (c.type === "paragraph") {
      const p = paragraph(c, ctx, i);
      if (p) children.push(p);
    } else if (c.type === "bulletList" || c.type === "orderedList") {
      const nested = listBlock(c, ctx, depth + 1, i);
      if (nested) children.push(nested);
    }
  });
  return children.length > 0 ? h("li", { key }, ...children) : null;
}

function listBlock(node: Obj, ctx: Ctx, depth: number, key: number): ReactNode {
  if (depth > MAX_DEPTH || !take(ctx)) return null;
  const items: ReactNode[] = [];
  list(node.content).forEach((raw, i) => {
    if (!isObj(raw) || raw.type !== "listItem") return;
    const li = listItem(raw, ctx, depth, i);
    if (li) items.push(li);
  });
  if (items.length === 0) return null;
  return h(node.type === "orderedList" ? "ol" : "ul", { key }, ...items);
}

function quote(node: Obj, ctx: Ctx, key: number): ReactNode {
  if (!take(ctx)) return null;
  const paras: ReactNode[] = [];
  list(node.content).forEach((p, i) => {
    if (isObj(p) && p.type === "paragraph") {
      const el = paragraph(p, ctx, i);
      if (el) paras.push(el);
    }
  });
  if (paras.length === 0) return null;
  // The callout has a thick border and its own role: it never relies on colour.
  return node.type === "callout"
    ? h("div", { key, role: "note", className: "lesson-callout" }, ...paras)
    : h("blockquote", { key }, ...paras);
}

function tableBlock(node: Obj, ctx: Ctx, key: number): ReactNode {
  if (!take(ctx)) return null;
  const rows = list(node.content).filter(isObj).filter((r) => r.type === "tableRow");
  if (rows.length === 0) return null;
  ctx.tables += 1;
  const label = `Table ${ctx.tables}`;

  const cellsOf = (row: Obj) =>
    list(row.content)
      .filter(isObj)
      .filter((c) => c.type === "tableCell" || c.type === "tableHeader");

  const first = cellsOf(rows[0]);
  const hasHeader = first.length > 0 && first.every((c) => c.type === "tableHeader");

  const renderRow = (row: Obj, index: number, inHead: boolean): ReactNode => {
    const cells: ReactNode[] = [];
    cellsOf(row).forEach((cell, j) => {
      if (!take(ctx)) return;
      const paras: ReactNode[] = [];
      list(cell.content).forEach((p, k) => {
        if (isObj(p) && p.type === "paragraph") {
          const el = paragraph(p, ctx, k);
          if (el) paras.push(el);
        }
      });
      const isHeader = cell.type === "tableHeader";
      cells.push(
        h(
          isHeader ? "th" : "td",
          isHeader ? { key: j, scope: inHead ? "col" : "row" } : { key: j },
          ...paras,
        ),
      );
    });
    return h("tr", { key: index }, ...cells);
  };

  const head = hasHeader ? h("thead", null, renderRow(rows[0], 0, true)) : null;
  const bodyRows = rows.slice(hasHeader ? 1 : 0).map((r, i) => renderRow(r, i, false));

  // A labelled, keyboard-reachable region: wide tables scroll inside it, never the whole page.
  return h(
    "div",
    { key, className: "lesson-table-scroll", role: "region", "aria-label": label, tabIndex: 0 },
    h("table", null, head, h("tbody", null, ...bodyRows)),
  );
}

function image(node: Obj, ctx: Ctx, key: number): ReactNode {
  if (!take(ctx)) return null;
  const attrs = isObj(node.attrs) ? node.attrs : {};
  const decorative = attrs.decorative === true;
  const alt = typeof attrs.alt === "string" ? attrs.alt.trim().slice(0, 500) : "";
  const id = typeof attrs.assetId === "string" && UUID.test(attrs.assetId) ? attrs.assetId : null;
  const url = id && ctx.options.imageUrl ? safeMediaUrl(ctx.options.imageUrl(id)) : null;

  if (url) {
    return h(
      "figure",
      { key, className: "lesson-figure" },
      h("img", { src: url, alt: decorative ? "" : alt, loading: "lazy" }),
    );
  }
  // Not available yet: the description is still shown, so nothing is lost.
  if (decorative || alt === "") return null;
  return h("p", { key, className: "lesson-media-note" }, `Image: ${alt}`);
}

function video(node: Obj, ctx: Ctx, key: number): ReactNode {
  if (!take(ctx)) return null;
  const attrs = isObj(node.attrs) ? node.attrs : {};
  const id = typeof attrs.videoId === "string" && UUID.test(attrs.videoId) ? attrs.videoId : null;
  const player = id && ctx.options.renderVideo ? ctx.options.renderVideo(id) : null;
  if (player) return h("div", { key, className: "lesson-video" }, player);
  return h("p", { key, className: "lesson-media-note" }, "This lesson has a video that cannot be shown yet.");
}

function block(node: unknown, ctx: Ctx, key: number): ReactNode {
  if (!isObj(node)) return null;
  switch (node.type) {
    case "paragraph":
      return paragraph(node, ctx, key);
    case "heading":
      return heading(node, ctx, key);
    case "bulletList":
    case "orderedList":
      return listBlock(node, ctx, 1, key);
    case "blockquote":
    case "callout":
      return quote(node, ctx, key);
    case "table":
      return tableBlock(node, ctx, key);
    case "image":
      return image(node, ctx, key);
    case "video":
      return video(node, ctx, key);
    default:
      return null;
  }
}

export function renderLesson(doc: unknown, options: RenderOptions = {}): ReactNode[] {
  if (!isObj(doc) || doc.type !== "doc" || !Array.isArray(doc.content)) {
    return [h("p", { key: "invalid" }, "This lesson could not be displayed. Please tell your instructor.")];
  }
  const ctx: Ctx = { nodes: 0, tables: 0, options };
  const out: ReactNode[] = [];
  doc.content.forEach((b, i) => {
    const el = block(b, ctx, i);
    if (el) out.push(el);
  });
  if (ctx.nodes > MAX_NODES) {
    out.push(h("p", { key: "limit" }, "This lesson is too long to display completely. Please tell your instructor."));
  }
  return out;
}

