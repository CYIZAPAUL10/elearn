import { describe, expect, it } from "vitest";
import {
  countBySeverity,
  describeLocation,
  filterBySeverity,
  type Issue,
  type PublishReport,
  type Severity,
} from "./issues";

const issue = (severity: Severity, rule: string, location: number[] = []): Issue => ({
  rule, severity, location, message: `message ${rule}`, fix: `fix ${rule}`,
});

const report: PublishReport = {
  courseIssues: [issue("error", "A"), issue("advisory", "B")],
  lessons: [
    { lessonId: "1", lessonTitle: "One", moduleTitle: "M", issues: [issue("warning", "C", [2]), issue("error", "D", [0])] },
    { lessonId: "2", lessonTitle: "Two", moduleTitle: "M", issues: [issue("advisory", "E")] },
  ],
};

describe("issue helpers", () => {
  it("describes where an issue is", () => {
    expect(describeLocation([])).toBe("The whole lesson");
    expect(describeLocation([0])).toBe("Item 1 in the lesson");
    expect(describeLocation([2, 0, 1])).toBe("Item 3 in the lesson");
  });

  it("keeps only one severity and drops empty groups, in the original order", () => {
    const errors = filterBySeverity(report, "error");
    expect(errors.courseIssues.map((i) => i.rule)).toEqual(["A"]);
    expect(errors.lessons.map((l) => [l.lessonId, l.issues.map((i) => i.rule)])).toEqual([["1", ["D"]]]);

    const advice = filterBySeverity(report, "advisory");
    expect(advice.courseIssues.map((i) => i.rule)).toEqual(["B"]);
    expect(advice.lessons.map((l) => l.lessonId)).toEqual(["2"]);
  });

  it("returns nothing when no issue has that severity", () => {
    const none = filterBySeverity({ courseIssues: [], lessons: [] }, "error");
    expect(none).toEqual({ courseIssues: [], lessons: [] });
  });

  it("counts every severity, course level and lesson level", () => {
    expect(countBySeverity(report)).toEqual({ error: 2, warning: 1, advisory: 2 });
    expect(countBySeverity({ courseIssues: [], lessons: [] })).toEqual({ error: 0, warning: 0, advisory: 0 });
  });

  it("does not change the report it is given", () => {
    const before = JSON.stringify(report);
    filterBySeverity(report, "warning");
    expect(JSON.stringify(report)).toBe(before);
  });
});