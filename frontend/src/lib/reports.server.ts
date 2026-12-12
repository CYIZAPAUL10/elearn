import "server-only";
import { cache } from "react";
import { apiFetch } from "./api";
import type { Fetched } from "./learning";
import type { CourseReport, OrgReport } from "./reports";

async function getJson<T>(path: string): Promise<Fetched<T>> {
  try {
    const res = await apiFetch(path);
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

export const getOrgReport = cache(() => getJson<OrgReport>("/orgs/current/reports/courses"));
export const getCourseReport = cache((courseId: string) => getJson<CourseReport>(`/courses/${courseId}/report`));