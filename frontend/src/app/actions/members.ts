"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
import type { FormState } from "@/lib/form-state";
import { isUuid } from "@/lib/learning";
import { cleanRoles } from "@/lib/people";
type ApiError = { fields?: Record<string, string[]>; message?: string };
const BUSY = "Too many attempts. Please wait a minute and try again.";
const DOWN = "We could not reach the server. Please try again.";
function text(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}
function passwordErrors(password: string, confirm: string): Record<string, string[]> {
  if (!password) return { password: ["Type a temporary password."] };
  if (!confirm) return { confirmPassword: ["Type the password again to confirm it."] };
  if (password !== confirm) {
    return { confirmPassword: ["The passwords do not match. Type the same password in both fields."] };
  }
  return {};
}
async function problem(res: Response, values: Record<string, string>): Promise<FormState> {
  const data = (await res.json().catch(() => ({}))) as ApiError;
  if ((res.status === 400 || res.status === 409) && data.fields) return { errors: data.fields, values };
  if (res.status === 429) return { message: BUSY, values };
  if (res.status === 404) {
    return { message: "That person was not found. They may already have been removed.", values };
  }
  return { message: data.message ?? "Something went wrong. Please try again.", values };
}
export async function createMemberAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const displayName = text(formData, "displayName");
  const email = text(formData, "email");
  const username = text(formData, "username");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const roles = cleanRoles(formData.getAll("roles").map(String));
  const values = { displayName, email, username, roles: roles.join(",") };
  const errors: Record<string, string[]> = { ...passwordErrors(password, confirmPassword) };
  if (!displayName) errors.displayName = ["Enter the person's name."];
  if (!email && !username) errors.email = ["Enter an email address, or choose a username if they have no email."];
  if (roles.length === 0) errors.roles = ["Choose at least one role."];
  if (Object.keys(errors).length > 0) return { errors, values };
  let res: Response;
  try {
    res = await apiPost("/orgs/current/members", {
      displayName,
      email: email || undefined,
      username: username || undefined,
      password,
      roles,
    });
  } catch {
    return { message: DOWN, values };
  }
  if (res.status === 201) {
    const data = (await res.json()) as { member: { id: string } };
    revalidatePath("/admin/people");
    redirect(`/admin/people/${data.member.id}/edit?notice=created`);
  }
  return problem(res, values);
}
export async function updateDetailsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = text(formData, "id");
  const displayName = text(formData, "displayName");
  const email = text(formData, "email");
  const username = text(formData, "username");
  const at = String(Date.now());
  const values = { displayName, email, username, at };
  if (!isUuid(id)) return { message: "That person was not found.", values };
  if (!displayName) return { errors: { displayName: ["Enter the person's name."] }, values };
  if (!email && !username) {
    return { errors: { email: ["A person needs an email address or a username to sign in."] }, values };
  }
  let res: Response;
  try {
    res = await apiPost(`/orgs/current/members/${id}/details`, {
      displayName,
      email: email || null,
      username: username || null,
    });
  } catch {
    return { message: DOWN, values };
  }
  if (res.ok) {
    const d = (await res.json().catch(() => ({}))) as {
      changed?: boolean;
      signInChanged?: boolean;
      nameChanged?: boolean;
      certificatesReissued?: number;
    };
    revalidatePath("/admin/people");
    if (!d.changed) return { success: "Nothing was changed.", values };
    const parts: string[] = ["The details were saved."];
    if (d.signInChanged) parts.push("The person was signed out everywhere and must sign in again with the new details.");
    if (d.nameChanged && (d.certificatesReissued ?? 0) > 0) {
      parts.push(`${d.certificatesReissued} certificate(s) were issued again with the new name.`);
    }
    return { success: parts.join(" "), values };
  }
  return problem(res, values);
}
export async function setPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = text(formData, "id");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const at = String(Date.now());
  const values = { at };
  if (!isUuid(id)) return { message: "That person was not found.", values };
  const errors = passwordErrors(password, confirmPassword);
  if (Object.keys(errors).length > 0) return { errors, values };
  let res: Response;
  try {
    res = await apiPost(`/orgs/current/members/${id}/password`, { password });
  } catch {
    return { message: DOWN, values };
  }
  if (res.ok) {
    return {
      success:
        "The temporary password was set and the person was signed out everywhere. Tell them the password in person or by phone. It is not shown again. They must choose their own password the next time they sign in.",
      values,
    };
  }
  return problem(res, values);
}
export async function deleteMemberAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = text(formData, "id");
  const confirm = String(formData.get("confirm") ?? "");
  const values = { confirm };
  if (!isUuid(id)) return { message: "That person was not found.", values };
  if (!confirm.trim()) return { errors: { confirm: ["Type the words to confirm."] }, values };
  let res: Response;
  try {
    res = await apiPost(`/orgs/current/members/${id}/delete`, { confirm });
  } catch {
    return { message: DOWN, values };
  }
  if (res.ok) {
    revalidatePath("/admin/people");
    redirect("/admin/people");
  }
  return problem(res, values);
}