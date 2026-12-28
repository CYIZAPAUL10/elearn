import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Table from "@tiptap/extension-table";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { toStoredDoc } from "./convert";
import { applyHeadings, readCount, readHeadings, sizeText, tableAt, type Headings } from "./table";

const schema = getSchema([StarterKit, Table, TableRow, TableHeader, TableCell]);
const cell = (type: string, text: string) => ({ type, content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

function start() {
  const rows = ["a", "b", "c"].map((r) => ({
    type: "tableRow",
    content: [1, 2].map((c) => cell("tableCell", `${r}${c}`)),
  }));
  const doc = schema.nodeFromJSON({ type: "doc", content: [{ type: "table", content: rows }, { type: "paragraph" }] });
  let at = 0;
  doc.descendants((n, pos) => {
    if (n.text === "b2") at = pos;
  });
  return EditorState.create({ doc, selection: TextSelection.create(doc, at) });
}
function withHeadings(h: Headings) {
  const tr = start().tr;
  applyHeadings(tr, h);
  return tr;
}
const types = (tr: ReturnType<typeof withHeadings>) => {
  const out: string[] = [];
  tr.doc.firstChild!.forEach((row) => {
    let line = "";
    row.forEach((c) => (line += c.type.name === "tableHeader" ? "H" : "-"));
    out.push(line);
  });
  return out;
};

describe("table headings", () => {
  it("finds the table around the cursor", () => {
    expect(tableAt(start().selection)).toMatchObject({ rows: 3, cols: 2, rowIndex: 1, colIndex: 1 });
    const end = start();
    expect(tableAt(TextSelection.atEnd(end.doc))).toBeNull();
  });

  it("marks the first row, the first column, both or neither", () => {
    expect(types(withHeadings({ row: true, column: false }))).toEqual(["HH", "--", "--"]);
    expect(types(withHeadings({ row: true, column: true }))).toEqual(["HH", "H-", "H-"]);
    expect(types(withHeadings({ row: false, column: true }))).toEqual(["H-", "H-", "H-"]);
    expect(types(withHeadings({ row: false, column: false }))).toEqual(["--", "--", "--"]);
  });

  it("reads back what it wrote, and keeps every word", () => {
    for (const h of [{ row: true, column: false }, { row: true, column: true }, { row: false, column: false }]) {
      const tr = withHeadings(h);
      expect(readHeadings(tr.doc.firstChild!)).toEqual(h);
      expect(tr.doc.textContent).toBe("a1a2b1b2c1c2");
    }
  });

  it("keeps both kinds of heading when the lesson is saved", () => {
    const saved = JSON.stringify(toStoredDoc(withHeadings({ row: true, column: true }).doc.toJSON()).doc);
    expect(saved.match(/"tableHeader"/g)).toHaveLength(4);
    expect(saved.match(/"tableCell"/g)).toHaveLength(2);
  });
});

describe("table size", () => {
  it("accepts whole numbers in range only", () => {
    expect(readCount(" 4 ", "columns", 1, 20)).toEqual({ value: 4 });
    for (const bad of ["", "0", "21", "2.5", "-3", "two"]) {
      expect(readCount(bad, "columns", 1, 20), bad).toEqual({ error: "Enter the number of columns, from 1 to 20." });
    }
  });

  it("says the size in words", () => {
    expect(sizeText(1, 1)).toBe("1 row and 1 column");
    expect(sizeText(4, 3)).toBe("4 rows and 3 columns");
  });
});
