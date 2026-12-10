"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
import { summariseEnrolment, type EnrolCounts } from "@/lib/enrol";
import type { FormState } from "@/lib/form-state";
import { isUuid } from "@/lib/learning";

export async function enrolSelectedAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const courseId = String(formData.get("courseId") ?? "");
  const userIds = formData.getAll("userId").map(String).filter(isUuid);
  const at = String(Date.now());

  if (!isUuid(courseId)) return { message: "That course was not found.", values: { at } };
  if (userIds.length === 0) return { message: "Choose at least one person to enrol.", values: { at } };
  if (userIds.length > 200) return { message: "Choose up to 200 people at a time.", values: { at } };

  let res: Response;
  try {
    res = await apiPost(`/courses/${courseId}/enrollments/bulk`, { userIds });
  } catch {
    return { message: "We could not reach the server. Please try again.", values: { at } };
  }

  if (res.status === 200) {
    const counts = (await res.json()) as EnrolCounts;
    revalidatePath(`/admin/enrolments/${courseId}`);
    return { success: summariseEnrolment(counts), values: { at } };
  }
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (res.status === 409) return { message: data.message ?? "This course cannot take new enrolments.", values: { at } };
  if (res.status === 404) return { message: "That course was not found.", values: { at } };
  if (res.status === 429) return { message: "Too many attempts. Please wait a minute and try again.", values: { at } };
  return { message: "Something went wrong. Please try again.", values: { at } };
}

export async function withdrawAction(formData: FormData) {
  const courseId = String(formData.get("courseId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  if (!isUuid(courseId)) redirect("/admin/enrolments");

  let ok = false;
  if (isUuid(userId)) {
    try {
      ok = (await apiPost(`/courses/${courseId}/enrollments/${userId}/withdraw`)).ok;
    } catch {
      ok = false;
    }
  }
  revalidatePath(`/admin/enrolments/${courseId}`);
  redirect(`/admin/enrolments/${courseId}?notice=${ok ? "withdrawn" : "withdraw_failed"}`);
}