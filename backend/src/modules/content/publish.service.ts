import { validateDocument, type Doc } from "./schema";
import { canPublish, checkDocument, type Issue, type VideoInfo } from "./checker";
export type PublishLesson = { id: string; title: string; moduleTitle: string; body: unknown };

export type PublishInput = {
  learningOutcome: string;
  lessons: PublishLesson[];
  videos?: Record<string, VideoInfo | undefined>;
};
export type LessonReport = {
  lessonId: string;
  lessonTitle: string;
  moduleTitle: string;
  issues: Issue[];  
};
export type PublishReport = {
  courseIssues: Issue[];
  lessons: LessonReport[];
  docs: Record<string, Doc>; // exactly what was checked, so exactly this is published
  blocking: boolean;
  needsAcknowledgment: boolean;
};

const error = (rule: string, message: string, fix: string): Issue => ({
  rule,
  severity: "error",
  location: [],
  message,
  fix,
});

export function evaluateCourse(input: PublishInput): PublishReport {
  const courseIssues: Issue[] = [];
  if (input.learningOutcome.trim() === "") {
    courseIssues.push(
      error(
        "COURSE_NO_OUTCOME",
        "The course has no learning outcome. Learners need to know what they will be able to do after the course.",
        "Add a short learning outcome statement to the course details.",
      ),
    );
  }
  if (input.lessons.length === 0) {
    courseIssues.push(
      error("COURSE_NO_LESSONS", "The course has no lessons yet.", "Add at least one lesson."),
    );
  }

  const lessons: LessonReport[] = [];
  const docs: Record<string, Doc> = {};
  for (const l of input.lessons) {
    const parsed = validateDocument(l.body);
    let issues: Issue[];
    if (!parsed.ok) {
      issues = [
        error(
          "BODY_INVALID",
          `This lesson contains content that is not allowed: ${parsed.errors[0]?.message ?? "unknown problem"}`,
          "Remove the content that is not allowed, or restore an earlier version.",
        ),
      ];
    } else {
      docs[l.id] = parsed.doc;
      issues = checkDocument(parsed.doc, { videos: input.videos ?? {} });
      if (parsed.doc.content.length === 0) {
        issues.unshift(
          error("LESSON_EMPTY", "This lesson is empty.", "Write the lesson, or delete it."),
        );
      }
    }
    if (issues.length > 0) {
      lessons.push({ lessonId: l.id, lessonTitle: l.title, moduleTitle: l.moduleTitle, issues });
    }
  }

  const all = [...courseIssues, ...lessons.flatMap((l) => l.issues)];
  return {
    courseIssues,
    lessons,
    docs,
    blocking: !canPublish(all),
    needsAcknowledgment: all.some((i) => i.severity === "warning"),
  };
}