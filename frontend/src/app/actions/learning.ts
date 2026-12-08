"use server";

import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
import { isAnswerType, toAnswer, type AnswerValue } from "@/lib/quiz/answers";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function markCompleteAction(formData: FormData) {
  const courseId = String(formData.get("courseId") ?? "");
  const lessonId = String(formData.get("lessonId") ?? "");
  // The ids go into a redirect address, so only real ids are accepted.
  if (!UUID.test(courseId) || !UUID.test(lessonId)) redirect("/dashboard");

  let ok = false;
  try {
    const res = await apiPost(`/me/courses/${courseId}/lessons/${lessonId}/complete`);
    ok = res.ok;
  } catch {
    ok = false;
  }
  redirect(`/courses/${courseId}/lessons/${lessonId}?notice=${ok ? "completed" : "complete_failed"}`);
}

// Starts a quiz attempt, or resumes the one in progress.
export async function startQuizAction(formData: FormData) {
  const courseId = String(formData.get("courseId") ?? "");
  const moduleId = String(formData.get("moduleId") ?? "");
  if (!UUID.test(courseId) || !UUID.test(moduleId)) redirect("/dashboard");

  const base = `/courses/${courseId}/modules/${moduleId}/quiz`;
  let target = `${base}?notice=start_failed`;
  try {
    const res = await apiPost(`/me${base}/attempts`, {});
    if (res.ok) {
      const data = (await res.json()) as { current?: { id?: unknown } };
      const id = data.current?.id;
      if (typeof id === "string" && UUID.test(id)) target = `${base}?attempt=${id}`;
    } else if (res.status === 409) {
      target = `${base}?notice=no_attempts`;
    }
  } catch {
    // the default target already says it failed
  }
  redirect(target);
}

// Submits every answer in the form. The form is the freshest copy, so it wins over saved answers.
export async function submitQuizAction(formData: FormData) {
  const courseId = String(formData.get("courseId") ?? "");
  const moduleId = String(formData.get("moduleId") ?? "");
  const attemptId = String(formData.get("attemptId") ?? "");
  if (!UUID.test(courseId) || !UUID.test(moduleId) || !UUID.test(attemptId)) redirect("/dashboard");

  const answers: Record<string, AnswerValue> = {};
  for (const [key, type] of formData.entries()) {
    if (!key.startsWith("t-") || typeof type !== "string") continue;
    const id = key.slice(2);
    if (!UUID.test(id) || !isAnswerType(type)) continue;
    const values = formData.getAll(`q-${id}`).filter((v): v is string => typeof v === "string");
    answers[id] = toAnswer(type, values);
  }

  const base = `/courses/${courseId}/modules/${moduleId}/quiz`;
  let ok = false;
  try {
    const res = await apiPost(`/me${base}/attempts/${attemptId}/submit`, { answers });
    ok = res.ok;
  } catch {
    ok = false;
  }
  redirect(`${base}?attempt=${attemptId}${ok ? "" : "&notice=submit_failed"}`);
}