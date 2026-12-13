import "server-only";
import { cache } from "react";
import { apiFetch } from "./api";
import type { AtProfileView, AtSummary } from "./at";
import type { Fetched } from "./learning";

async function getJson<T>(path: string): Promise<Fetched<T>> {
  try {
    const res = await apiFetch(path);
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

// A 404 means the feature is switched off.
export const getAtProfile = cache(() => getJson<AtProfileView>("/me/at-profile"));
export const getAtSummary = cache(() => getJson<AtSummary>("/orgs/current/at-summary"));