export type QuizStatus = "not_started" | "in_progress" | "passed" | "not_passed";

export const QUIZ_STATUS_LABEL: Record<QuizStatus, string> = {
  not_started: "Quiz not started",
  in_progress: "Quiz in progress",
  passed: "Quiz passed",
  not_passed: "Quiz not passed yet",
};