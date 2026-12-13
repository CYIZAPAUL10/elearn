"use server";

import { revalidatePath } from "next/cache";
import { apiPost } from "@/lib/api";
import type { FormState } from "@/lib/form-state";

export async function changeNameAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const displayName = String(formData.get("displayName") ?? "").trim();
  const at = String(Date.now());
  const values = { displayName, at };
  if (!displayName) return { errors: { displayName: ["Enter your name."] }, values };

  let res: Response;
  try {
    res = await apiPost("/me/display-name", { displayName });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  if (res.ok) {
    const data = (await res.json().catch(() => ({}))) as {
      displayName?: string;
      changed?: boolean;
      certificatesReissued?: number;
    };
    revalidatePath("/", "layout");
    const name = data.displayName ?? displayName;
    if (!data.changed) return { success: `Your name is already ${name}.`, values: { displayName: name, at } };
    const n = data.certificatesReissued ?? 0;
    const extra =
      n > 0 ? ` ${n} ${n === 1 ? "certificate was" : "certificates were"} issued again with your new name.` : "";
    return { success: `Your name was changed to ${name}.${extra}`, values: { displayName: name, at } };
  }

  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (res.status === 400) {
    return {
      errors: { displayName: [data.message ?? "Enter a name of 1 to 80 characters."] },
      values,
    };
  }
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", values };
  }
  return { message: "Something went wrong. Please try again.", values };
}