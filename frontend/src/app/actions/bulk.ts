"use server";

import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
import type { FormState } from "@/lib/form-state";

const MAX_BYTES = 250_000;

export async function uploadCsvAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { errors: { file: ["Choose a CSV file to upload."] } };
  }
  if (file.size > MAX_BYTES) {
    return { errors: { file: ["The file is too large. It must be smaller than 250 kilobytes."] } };
  }

  const csv = await file.text();

  let res: Response;
  try {
    res = await apiPost("/orgs/current/bulk-imports", { csv });
  } catch {
    return { message: "We could not reach the server. Please try again." };
  }

  if (res.status === 202) redirect("/admin/import?notice=import_started");

  const data = (await res.json().catch(() => ({}))) as {
    fields?: Record<string, string[]>;
    message?: string;
  };
  if (res.status === 400 && data.fields) return { errors: data.fields };
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again." };
  }
  return { message: data.message ?? "Something went wrong. Please try again." };
}