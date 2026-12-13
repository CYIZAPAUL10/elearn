"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { apiPost } from "@/lib/api";

const PAGE = "/account/assistive-technology";

function back(code: string): never {
  revalidatePath(PAGE);
  redirect(`${PAGE}?notice=${code}`);
}

// Pressing the button is the agreement, so the request says so.
export async function saveAtAction(formData: FormData) {
  const selection = formData.getAll("selection").map(String);
  if (selection.length === 0) back("choose");

  let res: Response;
  try {
    res = await apiPost("/me/at-profile", { selection, agree: true });
  } catch {
    return back("failed");
  }
  if (res.ok) back("saved");
  if (res.status === 404) redirect("/dashboard");
  if (res.status === 400) back("invalid");
  if (res.status === 429) back("busy");
  back("failed");
}

export async function withdrawAtAction() {
  let res: Response;
  try {
    res = await apiPost("/me/at-profile/withdraw");
  } catch {
    return back("failed");
  }
  if (res.ok) back("withdrawn");
  if (res.status === 404) redirect("/dashboard");
  if (res.status === 429) back("busy");
  back("failed");
}