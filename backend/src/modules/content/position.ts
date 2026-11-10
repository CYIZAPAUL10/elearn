export const POSITION_STEP = 1024;
const MIN_GAP = 1e-6;

export function positionBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return POSITION_STEP;
  if (before === null) return (after as number) - POSITION_STEP;
  if (after === null) return before + POSITION_STEP;
  return (before + after) / 2;
}

export type Sibling = { id: string; position: number };
export type MovePlan =
  | { kind: "none" }
  | { kind: "single"; id: string; position: number }
  | { kind: "renumber"; order: string[] };

// Moves one item a single place up or down among its siblings.
export function planMove(
  siblings: Sibling[],
  id: string,
  direction: "up" | "down",
): MovePlan {
  const sorted = [...siblings].sort((a, b) => a.position - b.position);
  const i = sorted.findIndex((s) => s.id === id);
  if (i === -1) return { kind: "none" };
  if (direction === "up" && i === 0) return { kind: "none" };
  if (direction === "down" && i === sorted.length - 1) return { kind: "none" };

  const others = sorted.filter((s) => s.id !== id);
  const slot = direction === "up" ? i - 1 : i + 1; // new index among the others
  const before = others[slot - 1]?.position ?? null;
  const after = others[slot]?.position ?? null;

  if (before !== null && after !== null && after - before < MIN_GAP) {
    const order = others.map((s) => s.id);
    order.splice(slot, 0, id);
    return { kind: "renumber", order };
  }
  return { kind: "single", id, position: positionBetween(before, after) };
}