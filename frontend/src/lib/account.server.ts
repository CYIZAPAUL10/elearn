import "server-only";
import { cache } from "react";
import { apiFetch } from "./api";
import type { Fetched } from "./learning";

export type DeleteInfo = { allowed: boolean; needsPassword: boolean; phrase: string };

export const getDeleteInfo = cache(async (): Promise<Fetched<DeleteInfo>> => {
  try {
    const res = await apiFetch("/me/delete-account");
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as DeleteInfo };
  } catch {
    return { ok: false, status: 0 };
  }
});