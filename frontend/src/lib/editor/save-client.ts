import type { FailureKind } from "./autosave";
import type { Issue } from "../issues";

export type SaveResult =
  | { ok: true; version: number }
  | { ok: false; kind: FailureKind; currentVersion?: number; message?: string };

// Saves one lesson through the Next.js proxy. Every failure is turned into a kind
// the save logic understands, so a lost connection is never mistaken for a refusal.
export async function saveLesson(args: {
  courseId: string;
  lessonId: string;
  csrfToken: string;
  version: number;
  title: string;
  body: unknown;
  signal?: AbortSignal;
}): Promise<SaveResult> {
  let res: Response;
  try {
    res = await fetch(`/api/courses/${args.courseId}/lessons/${args.lessonId}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-csrf-token": args.csrfToken },
      body: JSON.stringify({ version: args.version, title: args.title, body: args.body }),
      signal: args.signal,
    });
  } catch {
    return { ok: false, kind: "network" };
  }

  if (res.ok) {
    const data = (await res.json().catch(() => null)) as { lesson?: { version?: number } } | null;
    const version = data?.lesson?.version;
    return typeof version === "number" ? { ok: true, version } : { ok: false, kind: "server" };
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string; currentVersion?: number; message?: string };
  if (res.status === 409 && data.error === "version_conflict") {
    return { ok: false, kind: "conflict", currentVersion: data.currentVersion, message: data.message };
  }
  if (res.status === 400) return { ok: false, kind: "invalid", message: data.message };
  if (res.status === 401) return { ok: false, kind: "signed_out" };
  if (res.status === 403 && data.error === "csrf_failed") return { ok: false, kind: "signed_out" };
  if (res.status === 403 || res.status === 404) return { ok: false, kind: "forbidden" };
  return { ok: false, kind: "server" };
}

export async function fetchLesson(courseId: string, lessonId: string) {
  try {
    const res = await fetch(`/api/courses/${courseId}/lessons/${lessonId}`, { credentials: "same-origin" });
    if (!res.ok) return null;
    return (await res.json()) as { lesson: { version: number; title: string; body: unknown } };
  } catch {
    return null;
  }
}

export type CheckResponse = { issues: Issue[]; canPublish: boolean; note: string };

// The accessibility check of the SAVED lesson, from the same checker the publish gate uses.
export async function fetchCheck(courseId: string, lessonId: string): Promise<CheckResponse | null> {
  try {
    const res = await fetch(`/api/courses/${courseId}/lessons/${lessonId}/check`, { credentials: "same-origin" });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<CheckResponse>;
    return Array.isArray(data.issues)
      ? { issues: data.issues, canPublish: Boolean(data.canPublish), note: String(data.note ?? "") }
      : null;
  } catch {
    return null;
  }
}

export async function fetchImageUrls(courseId: string): Promise<Record<string, string> | null> {
  try {
    const res = await fetch(`/api/courses/${courseId}/media/images`, { credentials: "same-origin" });
    if (!res.ok) return null;
    return ((await res.json()) as { images?: Record<string, string> }).images ?? {};
  } catch {
    return null;
  }
}