import "server-only";
import { cache } from "react";
import { apiKeyHeaders } from "./api-key";
export type PublicCourse = {
  id: string;
  title: string;
  description: string;
  estimatedMinutes: number | null;
  lessonCount: number;
  organizationName: string;
  coverUrl?: string | null;
};
export type PublicCourseDetail = {
  course: {
    id: string;
    title: string;
    description: string;
    learningOutcome: string;
    estimatedMinutes: number | null;
    organizationName: string;
    coverUrl?: string | null;
  };
  modules: { title: string; lessonCount: number }[];
  lessonCount: number;
};
export type PublicFetched<T> = { ok: true; data: T } | { ok: false; status: number };
const BASE = process.env.BACKEND_URL ?? "http://localhost:4000";
// Public data carries no cookies, so it can be kept for a minute and shared by every visitor.
async function getPublic<T>(path: string): Promise<PublicFetched<T>> {
  try {
    const res = await fetch(`${BASE}/api${path}`, { headers: apiKeyHeaders(), next: { revalidate: 60 } });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}
export async function getFeaturedCourses(): Promise<PublicCourse[]> {
  const result = await getPublic<{ courses: PublicCourse[] }>("/public/courses");
  return result.ok ? result.data.courses : [];
}
export const getPublicCourse = cache((courseId: string) =>
  getPublic<PublicCourseDetail>(`/public/courses/${courseId}`),
);
export async function getAllCourses(): Promise<PublicCourse[]> {
  const result = await getPublic<{ courses: PublicCourse[] }>("/public/courses?all=true");
  return result.ok ? result.data.courses : [];
}