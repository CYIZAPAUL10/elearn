"use server";
import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// A signed-in learner enrols themselves. The backend decides whether that is allowed.
export async function enrolAction(formData: FormData) {
  const courseId = String(formData.get("courseId") ?? "");
  // The id goes into a redirect address, so only a real id is accepted.
  if (!UUID.test(courseId)) redirect("/catalog");
  let target = `/catalog/${courseId}?notice=enrol_failed`;
  try {
    const res = await apiPost(`/me/courses/${courseId}/enroll`);
    if (res.ok) target = `/courses/${courseId}`;
    else if (res.status === 409) target = `/catalog/${courseId}?notice=enrol_closed`;
    else if (res.status === 404) target = `/catalog/${courseId}?notice=enrol_unavailable`;
  } catch {
    // the default target already says it failed
  }
  redirect(target);
}