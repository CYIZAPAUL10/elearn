// Spreadsheet programs run a cell as a formula when it starts with one of these
// characters. A learner can choose their own name, so every text cell is made safe.
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "number" ? String(value) : value;
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// The byte order mark lets Excel open the file as UTF-8, so names with accents display correctly.
export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  const lines = [header, ...rows].map((r) => r.map((c) => csvCell(c)).join(","));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}