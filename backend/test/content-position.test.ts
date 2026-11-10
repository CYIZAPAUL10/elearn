import { describe, it, expect } from "vitest";
import { POSITION_STEP, planMove, positionBetween, type MovePlan, type Sibling } from "../src/modules/content/position";

function apply(siblings: Sibling[], plan: MovePlan): string[] {
  let list = siblings.map((s) => ({ ...s }));
  if (plan.kind === "single") list = list.map((s) => (s.id === plan.id ? { ...s, position: plan.position } : s));
  if (plan.kind === "renumber") list = plan.order.map((id, i) => ({ id, position: (i + 1) * POSITION_STEP }));
  return list.sort((a, b) => a.position - b.position).map((s) => s.id);
}
const abcd: Sibling[] = [
  { id: "A", position: 1024 }, { id: "B", position: 2048 },
  { id: "C", position: 3072 }, { id: "D", position: 4096 },
];

describe("positionBetween", () => {
  it("handles empty, first, last and middle", () => {
    expect(positionBetween(null, null)).toBe(POSITION_STEP);
    expect(positionBetween(null, 1000)).toBe(1000 - POSITION_STEP);
    expect(positionBetween(1000, null)).toBe(1000 + POSITION_STEP);
    expect(positionBetween(1000, 2000)).toBe(1500);
  });
});

describe("planMove", () => {
  it("moves up and down by one place with a single update", () => {
    const up = planMove(abcd, "C", "up");
    expect(up.kind).toBe("single");
    expect(apply(abcd, up)).toEqual(["A", "C", "B", "D"]);
    const down = planMove(abcd, "B", "down");
    expect(down.kind).toBe("single");
    expect(apply(abcd, down)).toEqual(["A", "C", "B", "D"]);
  });
  it("moves to the very start and the very end", () => {
    expect(apply(abcd, planMove(abcd, "B", "up"))).toEqual(["B", "A", "C", "D"]);
    expect(apply(abcd, planMove(abcd, "C", "down"))).toEqual(["A", "B", "D", "C"]);
  });
  it("does nothing at the edges and for unknown ids", () => {
    expect(planMove(abcd, "A", "up")).toEqual({ kind: "none" });
    expect(planMove(abcd, "D", "down")).toEqual({ kind: "none" });
    expect(planMove(abcd, "Z", "up")).toEqual({ kind: "none" });
    expect(planMove([{ id: "A", position: 1 }], "A", "down")).toEqual({ kind: "none" });
  });
  it("renumbers when neighbours are too close, and still gives the right order", () => {
    const tight: Sibling[] = [
      { id: "A", position: 1 }, { id: "B", position: 1.0000000001 },
      { id: "C", position: 1.0000000002 }, { id: "D", position: 5 },
    ];
    const plan = planMove(tight, "C", "up");
    expect(plan.kind).toBe("renumber");
    expect(apply(tight, plan)).toEqual(["A", "C", "B", "D"]);
  });
  it("renumbers when two items share a position", () => {
    const same: Sibling[] = [
      { id: "A", position: 5 }, { id: "B", position: 5 }, { id: "C", position: 9 },
    ];
    const plan = planMove(same, "C", "up");
    expect(plan.kind).toBe("renumber");
    expect(apply(same, plan)).toHaveLength(3);
  });
  it("survives many moves without losing the order", () => {
    let list: Sibling[] = abcd.map((s) => ({ ...s }));
    for (let n = 0; n < 200; n++) {
      const id = ["A", "B", "C", "D"][n % 4];
      const dir = n % 3 === 0 ? "up" : "down";
      const plan = planMove(list, id, dir);
      const order = apply(list, plan);
      if (plan.kind === "single") list = list.map((s) => (s.id === plan.id ? { ...s, position: plan.position } : s));
      if (plan.kind === "renumber") list = plan.order.map((x, i) => ({ id: x, position: (i + 1) * POSITION_STEP }));
      expect([...list].sort((a, b) => a.position - b.position).map((s) => s.id)).toEqual(order);
    }
  });
});