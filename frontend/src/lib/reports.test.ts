import { describe, expect, it } from "vitest";
import { formatDay, sortLearners, type LearnerRow } from "./reports";

const row = (name: string, over: Partial<LearnerRow> = {}): LearnerRow => ({
  userId: name, name, signIn: `${name}@example.test`, enrolledAt: "2026-11-01T00:00:00Z",
  state: "not_started", percent: 0, completedLessons: 0, requiredLessons: 2, passedQuizzes: 0,
  requiredQuizzes: 1, completedAt: null, ...over,
});
const names = (rows: LearnerRow[]) => rows.map((r) => r.name);

describe("sorting the learner table", () => {
  it("sorts by name both ways without changing the original list", () => {
    const rows = [row("Cara"), row("Abel"), row("Bea")];
    expect(names(sortLearners(rows, "name", "asc"))).toEqual(["Abel", "Bea", "Cara"]);
    expect(names(sortLearners(rows, "name", "desc"))).toEqual(["Cara", "Bea", "Abel"]);
    expect(names(rows)).toEqual(["Cara", "Abel", "Bea"]);
  });
  it("sorts status in its natural order and breaks ties by name", () => {
    const rows = [row("Zed", { state: "completed" }), row("Amy", { state: "in_progress" }), row("Bob", { state: "in_progress" }), row("Cal")];
    expect(names(sortLearners(rows, "state", "asc"))).toEqual(["Cal", "Amy", "Bob", "Zed"]);
    expect(names(sortLearners(rows, "state", "desc"))).toEqual(["Zed", "Amy", "Bob", "Cal"]);
  });
  it("sorts by progress", () => {
    const rows = [row("A", { percent: 50 }), row("B", { percent: 100 }), row("C", { percent: 0 })];
    expect(names(sortLearners(rows, "percent", "desc"))).toEqual(["B", "A", "C"]);
  });
  it("always puts blank completion dates last", () => {
    const rows = [
      row("None"),
      row("Late", { completedAt: "2026-12-05T00:00:00Z" }),
      row("Early", { completedAt: "2026-12-01T00:00:00Z" }),
    ];
    expect(names(sortLearners(rows, "completedAt", "asc"))).toEqual(["Early", "Late", "None"]);
    expect(names(sortLearners(rows, "completedAt", "desc"))).toEqual(["Late", "Early", "None"]);
  });
  it("writes dates in full, in UTC", () => {
    expect(formatDay("2026-12-08T23:30:00.000Z")).toBe("8 December 2026");
  });
});