"use server";

import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
import type { FormState } from "@/lib/form-state";

export async function joinOrganizationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const code = String(formData.get("code") ?? "").trim();
  const values = { code };
  if (!code) return { errors: { code: ["Enter your join code."] }, values };

  let res: Response;
  try {
    res = await apiPost("/me/join-organization", { code });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  if (res.ok) redirect("/dashboard?notice=joined");

  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (res.status === 404 || res.status === 409) return { message: data.message, values };
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", values };
  }
  return { message: "Something went wrong. Please try again.", values };
}