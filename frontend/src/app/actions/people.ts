"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { apiPost } from "@/lib/api";
import { isUuid } from "@/lib/learning";
import { cleanRoles } from "@/lib/people";

function back(id: string, code: string): never {
  revalidatePath("/admin/people");
  redirect(`/admin/people/${id}?notice=${code}`);
}

export async function changeRolesAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) redirect("/admin/people?notice=not_found");
  const roles = cleanRoles(formData.getAll("roles").map(String));
  if (roles.length === 0) back(id, "no_roles");

  let res: Response;
  try {
    res = await apiPost(`/orgs/current/members/${id}/roles`, { roles });
  } catch {
    return back(id, "failed");
  }
  if (res.ok) {
    const data = (await res.json().catch(() => ({}))) as { changed?: boolean };
    back(id, data.changed ? "roles_saved" : "roles_same");
  }
  if (res.status === 404) redirect("/admin/people?notice=not_found");
  if (res.status === 429) back(id, "busy");
  if (res.status === 403) back(id, "refused");
  back(id, "failed");
}

export async function setAccessAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = String(formData.get("to") ?? "");
  if (!isUuid(id) || (to !== "disable" && to !== "enable")) redirect("/admin/people?notice=not_found");

  let res: Response;
  try {
    res = await apiPost(`/orgs/current/members/${id}/${to}`);
  } catch {
    return back(id, "failed");
  }
  if (res.ok) {
    const data = (await res.json().catch(() => ({}))) as { changed?: boolean };
    back(id, data.changed ? (to === "disable" ? "disabled" : "enabled") : "status_same");
  }
  if (res.status === 404) redirect("/admin/people?notice=not_found");
  if (res.status === 429) back(id, "busy");
  if (res.status === 403) back(id, "refused");
  back(id, "failed");
}