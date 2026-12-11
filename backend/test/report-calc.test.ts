import { describe, expect, it } from "vitest";
import { buildRows, summarise, type Facts } from "../src/modules/reports/calc";

const issued = new Date("2026-12-01T10:00:00Z");
function facts(over: Partial<Facts> = {}): Facts {
  return {
    courses: [{ id: "c1", title: "Course", state: "published" }],
    enrollments: ["u1", "u2", "u3"].map((u) => ({
      id: `e-${u}`, userId: u, courseId: "c1", enrolledAt: new Date("2026-11-01"),
      name: `Person ${u}`, email: `${u}@example.test`, username: null,
    })),
    lessons: [
      { id: "l1", courseId: "c1", required: true },
      { id: "l2", courseId: "c1", required: true },
      { id: "l3", courseId: "c1", required: false },
    ],
    quizzes: [{ id: "q1", courseId: "c1", required: true }],
    progress: [],
    attempts: [],
    certificates: [],
    ...over,
  };
}
const byUser = (f: Facts) => Object.fromEntries(buildRows(f).map((r) => [r.userId, r]));

describe("report calculation", () => {
  it("splits people into not started, in progress and completed", () => {
    const f = facts({
      progress: [
        { userId: "u1", lessonId: "l1", status: "complete" },
        { userId: "u1", lessonId: "l2", status: "complete" },
        { userId: "u2", lessonId: "l1", status: "in_progress" },
      ],
      attempts: [{ userId: "u1", quizId: "q1", passed: true }],
      certificates: [{ enrollmentId: "e-u1", issuedAt: issued }],
    });
    const rows = byUser(f);
    expect(rows.u1).toMatchObject({ state: "completed", percent: 100, completedAt: issued });
    expect(rows.u2!.state).toBe("in_progress");
    expect(rows.u3).toMatchObject({ state: "not_started", percent: 0, completedAt: null });
    expect(summarise(buildRows(f))).toEqual({ enrolled: 3, notStarted: 1, inProgress: 1, completed: 1 });
  });

  it("needs every required lesson and the required quiz, and ignores optional lessons", () => {
    const base = [
      { userId: "u1", lessonId: "l1", status: "complete" },
      { userId: "u1", lessonId: "l2", status: "complete" },
    ];
    expect(byUser(facts({ progress: base })).u1).toMatchObject({ state: "in_progress", percent: 67 });
    expect(byUser(facts({ progress: base, attempts: [{ userId: "u1", quizId: "q1", passed: false }] })).u1!.state).toBe("in_progress");
    expect(byUser(facts({ progress: base, attempts: [{ userId: "u1", quizId: "q1", passed: true }] })).u1!.state).toBe("completed");
  });

  it("counts a quiz as passed if any attempt passed, even when a later one failed", () => {
    const f = facts({
      progress: [
        { userId: "u1", lessonId: "l1", status: "complete" },
        { userId: "u1", lessonId: "l2", status: "complete" },
      ],
      attempts: [
        { userId: "u1", quizId: "q1", passed: true },
        { userId: "u1", quizId: "q1", passed: false },
      ],
    });
    expect(byUser(f).u1!.state).toBe("completed");
  });

  it("counts an attempt as having started, and an optional lesson as having started", () => {
    expect(byUser(facts({ attempts: [{ userId: "u2", quizId: "q1", passed: false }] })).u2!.state).toBe("in_progress");
    expect(byUser(facts({ progress: [{ userId: "u3", lessonId: "l3", status: "in_progress" }] })).u3!.state).toBe("in_progress");
  });

  it("never completes a course with nothing required, and shows no date before a certificate exists", () => {
    const empty = facts({ lessons: [{ id: "l3", courseId: "c1", required: false }], quizzes: [] });
    expect(byUser(empty).u1!.state).toBe("not_started");
    const done = facts({
      progress: [
        { userId: "u1", lessonId: "l1", status: "complete" },
        { userId: "u1", lessonId: "l2", status: "complete" },
      ],
      attempts: [{ userId: "u1", quizId: "q1", passed: true }],
    });
    expect(byUser(done).u1).toMatchObject({ state: "completed", completedAt: null });
  });
});