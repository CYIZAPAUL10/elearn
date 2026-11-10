import { describe, it, expect } from "vitest";
import { evaluateCourse, type PublishLesson } from "../src/modules/content/publish.service";

const ID = "11111111-1111-4111-8111-111111111111";
const doc = (...content: unknown[]) => ({ type: "doc", content });
const para = (text: string, attrs?: object) => ({
  type: "paragraph", ...(attrs ? { attrs } : {}), content: [{ type: "text", text }],
});
const lesson = (id: string, body: unknown): PublishLesson => ({ id, title: `Lesson ${id}`, moduleTitle: "Module", body });
const rulesOf = (r: ReturnType<typeof evaluateCourse>) => [
  ...r.courseIssues.map((i) => i.rule),
  ...r.lessons.flatMap((l) => l.issues.map((i) => i.rule)),
];

describe("publish gate", () => {
  it("passes a complete course and returns the checked documents", () => {
    const r = evaluateCourse({ learningOutcome: "Use a screen reader.", lessons: [lesson("1", doc(para("Short text.")))] });
    expect(r.blocking).toBe(false);
    expect(r.needsAcknowledgment).toBe(false);
    expect(r.docs["1"].type).toBe("doc");
  });
  it("blocks a course without a learning outcome or lessons", () => {
    const r = evaluateCourse({ learningOutcome: "  ", lessons: [] });
    expect(r.blocking).toBe(true);
    expect(rulesOf(r)).toEqual(["COURSE_NO_OUTCOME", "COURSE_NO_LESSONS"]);
  });
  it("blocks an empty lesson", () => {
    const r = evaluateCourse({ learningOutcome: "x", lessons: [lesson("1", doc())] });
    expect(r.blocking).toBe(true);
    expect(rulesOf(r)).toContain("LESSON_EMPTY");
  });
  it("blocks content that is not allowed", () => {
    const bad = doc({ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "strike" }] }] });
    const r = evaluateCourse({ learningOutcome: "x", lessons: [lesson("1", bad)] });
    expect(r.blocking).toBe(true);
    expect(rulesOf(r)).toContain("BODY_INVALID");
    expect(r.docs["1"]).toBeUndefined();
  });
  it("blocks accessibility errors, and names the lesson", () => {
    const body = doc({ type: "image", attrs: { assetId: ID, alt: "", decorative: false } });
    const r = evaluateCourse({ learningOutcome: "x", lessons: [lesson("1", body)] });
    expect(r.blocking).toBe(true);
    expect(r.lessons[0].lessonTitle).toBe("Lesson 1");
    expect(rulesOf(r)).toContain("IMAGE_NO_ALT");
  });
  it("needs acknowledgment for warnings but does not block", () => {
    const r = evaluateCourse({ learningOutcome: "x", lessons: [lesson("1", doc(para("Some text.", { textAlign: "justify" })))] });
    expect(r.blocking).toBe(false);
    expect(r.needsAcknowledgment).toBe(true);
  });
  it("does not need acknowledgment for advice only", () => {
    const long = doc(...Array.from({ length: 9 }, () => para("Short words end here. ".repeat(25))));
    const r = evaluateCourse({ learningOutcome: "x", lessons: [lesson("1", long)] });
    expect(rulesOf(r)).toContain("LESSON_TOO_LONG");
    expect(r.blocking).toBe(false);
    expect(r.needsAcknowledgment).toBe(false);
  });
});