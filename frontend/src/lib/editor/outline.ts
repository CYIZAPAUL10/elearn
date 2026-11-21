import { toStoredDoc } from "./convert";

export type OutlineKind = "heading" | "table" | "link" | "image" | "video";
export type OutlineItem = {
  id: string;
  kind: OutlineKind;
  level?: number;
  label: string;
  index: number; // position of the block among the editor's top-level blocks
};

type Mark = { type: string; attrs?: { href?: unknown } };
type Node = { type?: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string; marks?: Mark[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function textOf(n: Node): string {
  if (n.type === "text") return n.text ?? "";
  if (n.type === "hardBreak") return " ";
  return (n.content ?? []).map(textOf).join("");
}

// Pieces of formatted text inside one link are joined into one link.
function collectLinks(top: Node): { href: string; text: string }[] {
  const out: { href: string; text: string }[] = [];
  let open: { href: string; text: string } | null = null;
  const walk = (n: Node) => {
    if (n.type === "hardBreak") return;
    if (n.type === "text") {
      const link = n.marks?.find((m) => m.type === "link");
      if (link) {
        const href = String(link.attrs?.href ?? "");
        if (open && open.href === href) open.text += n.text ?? "";
        else {
          open = { href, text: n.text ?? "" };
          out.push(open);
        }
      } else open = null;
      return;
    }
    open = null;
    (n.content ?? []).forEach(walk);
  };
  walk(top);
  return out;
}

export function buildOutline(doc: unknown): OutlineItem[] {
  if (!isObj(doc) || !Array.isArray(doc.content)) return [];
  const items: OutlineItem[] = [];
  (doc.content as Node[]).forEach((node, index) => {
    if (!isObj(node)) return;
    if (node.type === "heading") {
      const level = typeof node.attrs?.level === "number" ? node.attrs.level : 2;
      items.push({ id: `${index}-heading`, kind: "heading", level, label: textOf(node).trim() || "(empty heading)", index });
    } else if (node.type === "table") {
      const rows = node.content ?? [];
      const cols = rows[0]?.content?.length ?? 0;
      items.push({ id: `${index}-table`, kind: "table", label: `${rows.length} rows, ${cols} columns`, index });
    } else if (node.type === "image") {
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt.trim() : "";
      items.push({ id: `${index}-image`, kind: "image", label: alt || "(no description)", index });
    } else if (node.type === "video") {
      items.push({ id: `${index}-video`, kind: "video", label: "Video", index });
    }
    collectLinks(node).forEach((l, n) => {
      items.push({ id: `${index}-link-${n}`, kind: "link", label: l.text.trim() || "(empty link text)", index });
    });
  });
  return items;
}

// The checker numbers the blocks of the SAVED lesson, where blank paragraphs and
// unsupported blocks are gone. This finds the same block in the editor, by asking
// the converter which blocks survive.
export function editorIndexForStored(editorDoc: unknown, storedIndex: number): number | null {
  if (!isObj(editorDoc) || !Array.isArray(editorDoc.content) || storedIndex < 0) return null;
  let seen = -1;
  const blocks = editorDoc.content as unknown[];
  for (let i = 0; i < blocks.length; i++) {
    const kept = toStoredDoc({ type: "doc", content: [blocks[i]] }).doc.content.length;
    if (kept > 0) {
      seen += 1;
      if (seen === storedIndex) return i;
    }
  }
  return null;
}

// Where a top-level block starts, given the size of every block.
export function positionOfBlock(sizes: number[], index: number): number {
  return sizes.slice(0, index).reduce((a, b) => a + b, 0);
}