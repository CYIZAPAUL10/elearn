import { AT_OPTIONS } from "./options";

// Groups smaller than this are never shown (TRD privacy rule).
export const MIN_GROUP = 10;

// Counts only. A number below the minimum is returned as null, and when fewer than
// the minimum people have shared, every figure including the total is null.
export function aggregate(selections: string[][], min = MIN_GROUP) {
  const total = selections.length;
  const enough = total >= min;
  return {
    min,
    total: enough ? total : null,
    options: AT_OPTIONS.map((o) => {
      const n = selections.filter((s) => s.includes(o.id)).length;
      return { id: o.id, label: o.label, count: enough && n >= min ? n : null };
    }),
  };
}