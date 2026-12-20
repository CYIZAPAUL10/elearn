export type CourseState = "draft" | "published" | "archived";

export type StudioCourse = {
  id: string;
  title: string;
  description: string;
  learningOutcome: string;
  estimatedMinutes: number | null;
  state: CourseState;
  publishedAt: string | null;
  publishVersion: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  coverUrl?: string | null;
};
export type StudioLesson = {
  id: string;
  title: string;
  type: string;
  position: number;
  version: number;
  required: boolean;
  publishedAt: string | null;
  hasUnpublishedChanges: boolean;
};
export type StudioModule = {
  id: string;
  title: string;
  position: number;
  lessons: StudioLesson[];
};
export type StudioCourseView = { course: StudioCourse; modules: StudioModule[] };
export type Member = {
  id: string;
  displayName: string;
  email: string | null;
  username: string | null;
  roles: string[];
};
export type EnrollmentRow = {
  id: string;
  status: string;
  enrolledAt: string;
  user: { id: string; displayName: string; email: string | null; username: string | null };
};

export const STATE_LABEL: Record<CourseState, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

export const isStaff = (roles: string[]) => roles.includes("instructor") || roles.includes("admin");

export function lessonStatus(l: StudioLesson): string {
  if (!l.publishedAt) return "Draft, not published yet";
  return l.hasUnpublishedChanges ? "Published, with changes learners cannot see yet" : "Published";
}