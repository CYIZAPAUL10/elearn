import "server-only";
import { cache } from "react";
import { apiFetch } from "./api";
import type { QuizStatus } from "./quiz/labels";

export type LessonStatus = "not_started" | "in_progress" | "complete";

export type CourseSummary = {
  id: string;
  title: string;
  description: string;
  totalLessons: number;
  requiredLessons: number;
  completedRequired: number;
  percent: number;
  complete: boolean;
  continueLessonId: string | null;
  coverUrl?: string | null;
};
export type OutlineLesson = {
  id: string;
  title: string;
  required: boolean;
  estimatedMinutes: number | null;
  status: LessonStatus;
};
export type OutlineQuiz = { title: string; required: boolean; status: QuizStatus };
export type OutlineModule = { id: string; title: string; lessons: OutlineLesson[]; quiz: OutlineQuiz | null };
export type CourseView = {
  course: { id: string; title: string; description: string; learningOutcome: string; estimatedMinutes: number | null; coverUrl?: string | null };
  modules: OutlineModule[];
  progress: { requiredLessons: number; completedRequired: number; percent: number };
  completion: { complete: boolean; certificateId: string | null };
};
export type LessonView = {
  course: { id: string; title: string };
  lesson: { id: string; title: string; body: unknown; moduleTitle: string; status: "in_progress" | "complete" };
  modules: OutlineModule[];  
  position: { number: number; total: number };
  previous: { id: string; title: string } | null;
  next: { id: string; title: string } | null;
  images: Record<string, string>;
  videos: Record<string, { url: string; hasCaptions: boolean; transcript: string; visualDescription: string }>;
};

export type Fetched<T> = { ok: true; data: T } | { ok: false; status: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);

const STATUS_LABELS: Record<LessonStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  complete: "Completed",
};
export const statusLabel = (status: LessonStatus) => STATUS_LABELS[status];

async function getJson<T>(path: string): Promise<Fetched<T>> {
  try {
    const res = await apiFetch(path);
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

// cache() makes the page and its metadata share one backend call per request.
export const getMyCourses = cache(() => getJson<{ courses: CourseSummary[] }>("/me/courses"));
export const getCourseView = cache((courseId: string) => getJson<CourseView>(`/me/courses/${courseId}`));
export const getLessonView = cache((courseId: string, lessonId: string) =>
  getJson<LessonView>(`/me/courses/${courseId}/lessons/${lessonId}`),
);