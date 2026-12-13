"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
import type { FormState } from "@/lib/form-state";

export async function deleteAccountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const confirm = String(formData.get("confirm") ?? "");
  const password = String(formData.get("password") ?? "");
  const at = String(Date.now());
  const values = { confirm, at }; // the password is never sent back to the page

  let res: Response;
  try {
    res = await apiPost("/me/delete-account", { confirm, password: password || undefined });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  if (res.ok) {
    (await cookies()).delete("sid");
    redirect("/account-deleted");
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (res.status === 400) return { errors: { confirm: [data.message ?? "Type the words exactly as shown."] }, values };
  if (res.status === 403 && data.error === "wrong_password") {
    return { errors: { password: ["The password is not correct."] }, values };
  }
  if (res.status === 403) return { message: data.message ?? "This account cannot be deleted here.", values };
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait ten minutes and try again.", values };
  }
  return { message: "Something went wrong. Please try again.", values };
}