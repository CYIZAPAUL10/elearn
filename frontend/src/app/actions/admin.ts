"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { apiPost } from "@/lib/api";
import type { FormState } from "@/lib/form-state";

const ROLES = ["learner", "instructor", "admin"];

type ApiError = { fields?: Record<string, string[]>; message?: string };

export async function inviteAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const roles = formData
    .getAll("roles")
    .map(String)
    .filter((r) => ROLES.includes(r));
  const values = { email, roles: roles.join(",") };

  const errors: Record<string, string[]> = {};
  if (!email) errors.email = ["Enter the email address of the person you are inviting."];
  if (roles.length === 0) errors.roles = ["Choose at least one role."];
  if (Object.keys(errors).length > 0) return { errors, values };

  let res: Response;
  try {
    res = await apiPost("/orgs/current/invitations", { email, roles });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  if (res.status === 201) {
    revalidatePath("/admin");
    return { success: `Invitation sent to ${email}.`, values: { at: String(Date.now()) } };
  }

  const data = (await res.json().catch(() => ({}))) as ApiError;
  if (res.status === 400 && data.fields) return { errors: data.fields, values };
  if (res.status === 409 || res.status === 403 || res.status === 502) {
    return { message: data.message, values };
  }
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", values };
  }
  return { message: "Something went wrong. Please try again.", values };
}

export async function createJoinCodeAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const maxUses = String(formData.get("maxUses") ?? "").trim();
  const expiresInDays = String(formData.get("expiresInDays") ?? "").trim();
  const values = { maxUses, expiresInDays };

  const errors: Record<string, string[]> = {};
  if (!/^\d+$/.test(maxUses)) errors.maxUses = ["Enter a whole number, for example 100."];
  if (!/^\d+$/.test(expiresInDays)) {
    errors.expiresInDays = ["Enter a whole number of days, for example 30."];
  }
  if (Object.keys(errors).length > 0) return { errors, values };

  let res: Response;
  try {
    res = await apiPost("/orgs/current/join-codes", {
      maxUses: Number(maxUses),
      expiresInDays: Number(expiresInDays),
    });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  if (res.status === 201) {
    const data = (await res.json()) as { joinCode: { code: string } };
    revalidatePath("/admin");
    return {
      success: `Join code created: ${data.joinCode.code}`,
      values: { at: String(Date.now()) },
    };
  }

  const data = (await res.json().catch(() => ({}))) as ApiError;
  if (res.status === 400 && data.fields) return { errors: data.fields, values };
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", values };
  }
  return { message: data.message ?? "Something went wrong. Please try again.", values };
}

export async function revokeJoinCodeAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  let ok = false;
  try {
    const res = await apiPost(`/orgs/current/join-codes/${encodeURIComponent(id)}/revoke`);
    ok = res.ok;
  } catch {
    ok = false;
  }
  revalidatePath("/admin");
  redirect(ok ? "/admin?notice=code_revoked" : "/admin?notice=code_revoke_failed");
}

export async function createResetCodeAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const userId = String(formData.get("userId") ?? "");
  const at = String(Date.now());

  let res: Response;
  try {
    res = await apiPost(`/orgs/current/members/${encodeURIComponent(userId)}/reset-code`);
  } catch {
    return { message: "We could not reach the server. Please try again.", values: { at } };
  }

  if (res.status === 201) {
    const data = (await res.json()) as {
      resetCode: { code: string };
      member: { displayName: string };
    };
    return {
      success: `Reset code for ${data.member.displayName}: ${data.resetCode.code}. It works once and expires in 1 hour. Give it to the person in person or by phone.`,
      values: { at },
    };
  }

  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", values: { at } };
  }
  return { message: data.message ?? "Something went wrong. Please try again.", values: { at } };
}