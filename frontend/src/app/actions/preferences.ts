"use server";

import { cookies } from "next/headers";
import { apiPost } from "@/lib/api";
import { DEFAULT_PREFS, parsePrefs, type Prefs } from "@/lib/prefs";
import { clearCookiePrefs, setCookiePrefs } from "@/lib/prefs.server";

export type PrefsState = {
  prefs: Prefs;
  at: string;
  outcome: "saved" | "reset" | "device_only";
} | null;

async function account(path: string, body?: unknown): Promise<boolean> {
  try {
    return (await apiPost(path, body)).ok;
  } catch {
    return false;
  }
}

export async function savePreferencesAction(
  _prev: PrefsState,
  formData: FormData,
): Promise<PrefsState> {
  const at = String(Date.now());
  const signedIn = Boolean((await cookies()).get("sid")?.value);

  if (formData.get("intent") === "reset") {
    await clearCookiePrefs();
    const ok = signedIn ? await account("/me/preferences/reset") : true;
    return { prefs: DEFAULT_PREFS, at, outcome: ok ? "reset" : "device_only" };
  }

  // Whatever arrives is checked against the allowed lists, never trusted.
  const prefs = parsePrefs(Object.fromEntries(formData.entries()));
  await setCookiePrefs(prefs);
  const ok = signedIn ? await account("/me/preferences", prefs) : true;
  return { prefs, at, outcome: ok ? "saved" : "device_only" };
}