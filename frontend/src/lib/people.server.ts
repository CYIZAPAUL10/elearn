import "server-only";
import { cache } from "react";
import { apiFetch } from "./api";
import type { Fetched } from "./learning";
import type { Member } from "./people";

export const getPeople = cache(async (): Promise<Fetched<Member[]>> => {
  try {
    const res = await apiFetch("/orgs/current/members?include=disabled");
    if (!res.ok) return { ok: false, status: res.status };
    const data = (await res.json()) as { members: Member[] };
    return { ok: true, data: data.members };
  } catch {
    return { ok: false, status: 0 };
  }
});