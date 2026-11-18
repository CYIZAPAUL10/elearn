import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  MAX_JSON_CHARS,
  MAX_LIST_DEPTH,
  MAX_NODES,
  MAX_TABLE_COLS,
  MAX_TABLE_ROWS,
  MAX_TEXT,
  validateDocument,
} from "../src/modules/content/schema";

const file = fileURLToPath(new URL("../../frontend/src/lib/editor/contract.json", import.meta.url));
const contract = JSON.parse(readFileSync(file, "utf8")) as {
  limits: Record<string, number>;
  fixtures: { name: string; editor: unknown; stored: unknown }[];
};

describe("the contract between the editor and the server", () => {
  it("uses the same limits on both sides", () => {
    expect(contract.limits).toEqual({
      maxNodes: MAX_NODES,
      maxJsonChars: MAX_JSON_CHARS,
      maxText: MAX_TEXT,
      maxListDepth: MAX_LIST_DEPTH,
      maxTableRows: MAX_TABLE_ROWS,
      maxTableCols: MAX_TABLE_COLS,
    });
  });

  it("has at least ten fixtures", () => {
    expect(contract.fixtures.length).toBeGreaterThanOrEqual(10);
  });

  for (const f of contract.fixtures) {
    it(`accepts the saved form unchanged: ${f.name}`, () => {
      const result = validateDocument(f.stored);
      expect(result.ok, JSON.stringify(result)).toBe(true);
      if (result.ok) expect(result.doc).toEqual(f.stored);
    });
  }
});