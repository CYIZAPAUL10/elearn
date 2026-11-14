"use server";

import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";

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