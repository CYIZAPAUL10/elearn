export type OutcomeBlock = { kind: "text"; text: string } | { kind: "list"; items: string[] };
// Instructors type outcomes in a plain text box. A bullet sign (\u2022) starts a new point
// wherever it stands; "-" and "*" only at the start of a line, because sentences use them too.
export function outcomeBlocks(text: string): OutcomeBlock[] {
  const blocks: OutcomeBlock[] = [];
  for (const raw of text.replace(/\u2022/g, "\n\u2022 ").split(/\r?\n/)) {
    const line = raw.trim();
    const point = /^(?:\u2022|[-*]\s)\s*(.*)$/.exec(line);
    const value = point ? point[1]!.trim() : line;
    if (value === "") continue;
    const last = blocks.at(-1);
    if (!point) blocks.push({ kind: "text", text: value });
    else if (last?.kind === "list") last.items.push(value);
    else blocks.push({ kind: "list", items: [value] });
  }
  return blocks;
}