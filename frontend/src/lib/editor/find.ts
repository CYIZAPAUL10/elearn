export type Segment = { textStart: number; docPos: number; length: number };
export type TextRange = { start: number; end: number };
export type DocRange = { from: number; to: number };

// Matches do not overlap: searching "aa" in "aaa" finds one match.
export function findAll(text: string, query: string, matchCase: boolean): TextRange[] {
  if (query === "") return [];
  const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), matchCase ? "g" : "gi");
  const out: TextRange[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    out.push({ start: m.index, end: m.index + m[0].length });
    if (m[0].length === 0) re.lastIndex += 1;
  }
  return out;
}

// Turns a range in a block's plain text into positions in the editor's document.
export function mapRange(segments: Segment[], range: TextRange): DocRange | null {
  const at = (i: number) => segments.find((s) => i >= s.textStart && i < s.textStart + s.length);
  const a = at(range.start);
  const b = at(range.end - 1);
  if (!a || !b || range.end <= range.start) return null;
  return { from: a.docPos + (range.start - a.textStart), to: b.docPos + (range.end - 1 - b.textStart) + 1 };
}

// Which match comes next or before the selection. Wraps around. -1 when there are none.
export function nextIndex(matches: DocRange[], selFrom: number, selTo: number, dir: "next" | "prev"): number {
  if (matches.length === 0) return -1;
  if (dir === "next") {
    const i = matches.findIndex((m) => m.from >= selTo);
    return i === -1 ? 0 : i;
  }
  for (let i = matches.length - 1; i >= 0; i--) if (matches[i].to <= selFrom) return i;
  return matches.length - 1;
}