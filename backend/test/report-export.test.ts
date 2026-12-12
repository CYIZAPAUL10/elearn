import { describe, expect, it } from "vitest";
import { reportCsv, type ExportRow } from "../src/modules/reports/export";

const row = (over: Partial<ExportRow>): ExportRow => ({
  name: "Amina Uwase",
  signIn: "amina@example.test",
  state: "completed",
  percent: 100,
  completedLessons: 2,
  requiredLessons: 2,
  passedQuizzes: 1,
  requiredQuizzes: 1,
  enrolledAt: "2026-11-01T08:00:00.000Z",
  completedAt: "2026-12-05T10:00:00.000Z",
  ...over,
});

const lines = (csv: string) => csv.replace("\uFEFF", "").split("\r\n");

describe("report export", () => {
  it("writes a header and one line per person", () => {
    const out = lines(reportCsv([row({})]));
    expect(out[0]).toBe(
      "Name,Signs in with,Status,Progress percent,Lessons completed,Required lessons,Quizzes passed,Required quizzes,Enrolled on,Completed on",
    );
    expect(out[1]).toBe("Amina Uwase,amina@example.test,Completed,100,2,2,1,1,2026-11-01,2026-12-05");
  });
  it("leaves blank cells for no sign-in name and no completion date", () => {
    const out = lines(reportCsv([row({ signIn: null, state: "not_started", percent: 0, completedAt: null })]));
    expect(out[1]).toBe("Amina Uwase,,Not started,0,2,2,1,1,2026-11-01,");
  });
  it("makes a name that looks like a formula safe", () => {
    const out = lines(reportCsv([row({ name: "=cmd|' /C calc'!A0" })]));
    expect(out[1]?.startsWith("'=cmd|")).toBe(true);
  });
});