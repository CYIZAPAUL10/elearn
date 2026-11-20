import "server-only";
import { cache } from "react";
import { apiFetch } from "./api";
import type { Fetched } from "./learning";
import type { EnrollmentRow, Member, StudioCourse, StudioCourseView } from "./studio-types";

async function getJson<T>(path: string): Promise<Fetched<T>> {
  try {
    const res = await apiFetch(path);
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

// cache() lets the page and its metadata share one backend call per request.
export const getStudioCourses = cache(() => getJson<{ courses: StudioCourse[] }>("/courses"));
export const getStudioCourse = cache((id: string) => getJson<StudioCourseView>(`/courses/${id}`));
export const getMembers = cache(() => getJson<{ members: Member[] }>("/orgs/current/members"));
export const getEnrollments = cache((id: string) =>
  getJson<{ enrollments: EnrollmentRow[] }>(`/courses/${id}/enrollments`),
);

export type EditableLesson = {
  id: string;
  moduleId: string;
  title: string;
  type: string;
  version: number;
  body: unknown;
  hasUnpublishedChanges: boolean;
};

export const getEditableLesson = cache((courseId: string, lessonId: string) =>
  getJson<{ lesson: EditableLesson }>(`/courses/${courseId}/lessons/${lessonId}`),
);