"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
import type { FormState } from "@/lib/form-state";
export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const forced = formData.get("forced") === "1";
  const at = String(Date.now());
  const values = { at };
  const errors: Record<string, string[]> = {};
  if (!currentPassword) errors.currentPassword = ["Enter your current password."];
  if (!newPassword) {
    errors.newPassword = ["Create a new password."];
  } else if (!confirmPassword) {
    errors.confirmPassword = ["Enter your new password again to confirm it."];
  } else if (newPassword !== confirmPassword) {
    errors.confirmPassword = ["The passwords do not match. Type the same password in both fields."];
  }
  if (Object.keys(errors).length > 0) return { errors, values };
  let res: Response;
  try {
    res = await apiPost("/me/password", { currentPassword, newPassword });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }
  if (res.ok) {
    revalidatePath("/", "layout");
    if (forced) redirect("/dashboard");
    return { success: "Your password was changed. You were signed out on your other devices.", values };
  }
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    fields?: Record<string, string[]>;
    message?: string;
  };
  if (res.status === 400 && data.fields) return { errors: data.fields, values };
  if (res.status === 403 && data.error === "wrong_password") {
    return { errors: { currentPassword: ["The current password is not correct."] }, values };
  }
  if (res.status === 429) return { message: "Too many attempts. Please wait a minute and try again.", values };
  return { message: data.message ?? "Something went wrong. Please try again.", values };
}