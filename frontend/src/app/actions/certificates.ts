"use server";

import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
import { isUuid } from "@/lib/learning";

export async function setVerificationAction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const enabled = formData.get("enabled") === "true";
  if (!isUuid(id)) redirect("/certificates");
  const res = await apiPost(`/me/certificates/${id}/verification`, { enabled });
  redirect(`/certificates/${id}?notice=${res.ok ? (enabled ? "on" : "off") : "error"}`);
}