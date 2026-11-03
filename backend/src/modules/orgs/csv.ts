export type ImportRow = { row: number; email: string; role: string };
export const MAX_IMPORT_ROWS = 500;

function detectDelimiter(text: string): string {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const commas = (first.match(/,/g) ?? []).length;
  const semicolons = (first.match(/;/g) ?? []).length;
  return semicolons > commas ? ";" : ","; // some spreadsheets save with ;
}

// A small RFC 4180 parser: quoted fields, doubled quotes, CRLF, byte order mark.
export function parseCsv(input: string, delimiter = ","): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === delimiter) {
      row.push(field);
      field = "";
      i++;
      continue;
    }
    if (ch === "\r") {
      i++;
      continue;
    }
    if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""));
}

export function parseInviteCsv(
  input: string,
): { rows: ImportRow[] } | { error: string } {
  const text = input.replace(/^\uFEFF/, "");
  const table = parseCsv(text, detectDelimiter(text));
  if (table.length === 0) return { error: "The file is empty." };

  const header = table[0].map((h) => h.trim().toLowerCase());
  const emailIdx = header.indexOf("email");
  if (emailIdx === -1) {
    return { error: 'The first row must contain a column named "email".' };
  }
  const roleIdx = header.indexOf("role");

  const data = table.slice(1);
  if (data.length === 0) return { error: "The file has no rows below the header." };
  if (data.length > MAX_IMPORT_ROWS) {
    return {
      error: `The file has ${data.length} rows. You can import at most ${MAX_IMPORT_ROWS} at a time.`,
    };
  }

  return {
    rows: data.map((cells, i) => ({
      row: i + 1,
      email: (cells[emailIdx] ?? "").trim(),
      role: roleIdx === -1 ? "" : (cells[roleIdx] ?? "").trim(),
    })),
  };
}

// Spreadsheet programs run text that starts with = + - @ as a formula.
// A leading apostrophe turns it back into plain text.
export function csvCell(value: string): string {
  let v = value;
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  if (/[",\n\r]/.test(v)) v = `"${v.replace(/"/g, '""')}"`;
  return v;
}

export function buildErrorReport(
  errors: { row: number; email: string; reason: string }[],
): string {
  const lines = ["Row,Email,Reason"];
  for (const e of errors) {
    lines.push([String(e.row), csvCell(e.email), csvCell(e.reason)].join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`; // BOM so Excel reads UTF-8 correctly
}