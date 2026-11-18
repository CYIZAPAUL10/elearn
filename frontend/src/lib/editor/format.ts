// The lesson format, from the editor's side. The server defines the same format
// in backend/src/modules/content/schema.ts. contract.json and its two tests keep
// the two sides identical.

export const HEADING_LEVELS = [2, 3, 4] as const; // level 1 is the lesson title
export const ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export const FONT_STEPS = ["12", "14", "16", "18", "20", "24"] as const; // points
export const DEFAULT_FONT_STEP = "16";
export const MARK_ORDER = ["bold", "italic", "underline", "code", "link"] as const;

export const LIMITS = {
  maxNodes: 5000,
  maxJsonChars: 500_000,
  maxText: 20_000,
  maxListDepth: 4,
  maxTableRows: 100,
  maxTableCols: 20,
} as const;

export type StoredMark = { type: string; attrs?: { href: string } };
export type StoredNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: StoredNode[];
  text?: string;
  marks?: StoredMark[];
};
export type StoredDoc = { type: "doc"; content: StoredNode[] };

export function emptyDoc(): StoredDoc {
  return { type: "doc", content: [] };
}