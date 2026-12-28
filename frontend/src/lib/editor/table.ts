import type { Editor } from "@tiptap/core";
import type { Node as DocNode } from "@tiptap/pm/model";
import type { Selection, Transaction } from "@tiptap/pm/state";
import { LIMITS } from "./format";

/** Which cells are headings. Screen readers read them out with every cell they belong to. */
export type Headings = { row: boolean; column: boolean };
export type TableInfo = {
  pos: number;
  node: DocNode;
  rows: number;
  cols: number;
  rowIndex: number;
  colIndex: number;
  headings: Headings;
};

const isHeading = (cell: DocNode | null | undefined) => cell?.type.name === "tableHeader";

export function readHeadings(table: DocNode): Headings {
  const first = table.firstChild;
  let row = Boolean(first && first.childCount > 0);
  first?.forEach((cell) => {
    if (!isHeading(cell)) row = false;
  });
  let column = table.childCount > 1;
  table.forEach((r, _offset, i) => {
    if (i > 0 && !isHeading(r.firstChild)) column = false;
  });
  return { row, column };
}

/** The table around the cursor, or null. */
export function tableAt(selection: Selection): TableInfo | null {
  const { $from } = selection;
  // A selected block of cells starts at a row, so its own position is one level up.
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === "table") {
      return {
        pos: $from.before(d),
        node,
        rows: node.childCount,
        cols: node.firstChild?.childCount ?? 0,
        rowIndex: $from.index(d),
        colIndex: $from.depth > d ? $from.index(d + 1) : 0,
        headings: readHeadings(node),
      };
    }
  }
  return null;
}

/** Makes exactly the first row, the first column, both or neither into headings. */
export function applyHeadings(tr: Transaction, headings: Headings): boolean {
  const info = tableAt(tr.selection);
  if (!info) return false;
  const { tableHeader, tableCell } = tr.doc.type.schema.nodes;
  info.node.forEach((row, rowOffset, r) => {
    row.forEach((cell, cellOffset, c) => {
      const want = (r === 0 && headings.row) || (c === 0 && headings.column) ? tableHeader : tableCell;
      // Changing the type keeps the size, so later positions stay right.
      if (cell.type !== want) tr.setNodeMarkup(info.pos + 1 + rowOffset + 1 + cellOffset, want, cell.attrs);
    });
  });
  return true;
}

/** "4 rows and 3 columns" */
export function sizeText(rows: number, cols: number): string {
  return `${rows} ${rows === 1 ? "row" : "rows"} and ${cols} ${cols === 1 ? "column" : "columns"}`;
}

/** Reads a number typed by a person. Returns a message when it cannot be used. */
export function readCount(text: string, what: string, min: number, max: number): { value: number } | { error: string } {
  const t = text.trim();
  const value = Number(t);
  if (!/^\d+$/.test(t) || value < min || value > max) {
    return { error: `Enter the number of ${what}, from ${min} to ${max}.` };
  }
  return { value };
}

export function insertTable(ed: Editor, rows: number, cols: number, headings: Headings): void {
  ed.chain()
    .focus()
    .insertTable({ rows, cols, withHeaderRow: headings.row })
    .command(({ tr }) => applyHeadings(tr, headings))
    .run();
}

export function setHeadings(ed: Editor, change: Partial<Headings>): void {
  ed.chain()
    .focus()
    .command(({ tr }) => {
      const info = tableAt(tr.selection);
      return info ? applyHeadings(tr, { ...info.headings, ...change }) : false;
    })
    .run();
}

type Step = "addRowBefore" | "addRowAfter" | "addColumnBefore" | "addColumnAfter" | "deleteRow" | "deleteColumn";

/** Changes the size, and keeps the headings where they were: on the first row and column. */
export function changeSize(ed: Editor, step: Step): void {
  const before = tableAt(ed.state.selection);
  if (!before) return;
  ed.chain()
    .focus()
    [step]()
    .command(({ tr }) => {
      applyHeadings(tr, before.headings);
      return true;
    })
    .run();
}

export function canChangeSize(ed: Editor, step: Step): boolean {
  const t = tableAt(ed.state.selection);
  if (!t) return false;
  switch (step) {
    // Nothing goes above the heading row or before the heading column.
    case "addRowBefore":
      return t.rows < LIMITS.maxTableRows && !(t.headings.row && t.rowIndex === 0);
    case "addRowAfter":
      return t.rows < LIMITS.maxTableRows;
    case "addColumnBefore":
      return t.cols < LIMITS.maxTableCols && !(t.headings.column && t.colIndex === 0);
    case "addColumnAfter":
      return t.cols < LIMITS.maxTableCols;
    case "deleteRow":
      return t.rows > 1;
    case "deleteColumn":
      return t.cols > 1;
  }
}
