"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { apiPost } from "@/lib/api";
import { DEFAULT_PREFS, parsePrefs, type Prefs } from "@/lib/prefs";
import { clearCookiePrefs, resolvePrefs, setCookiePrefs } from "@/lib/prefs.server";
import { getCurrentUser } from "@/lib/session";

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
}// The header switch. Changes only the colour theme and keeps every other choice.
export async function setThemeAction(theme: string): Promise<void> {
  if (theme !== "light" && theme !== "dark") return;
  const user = await getCurrentUser();
  const prefs: Prefs = { ...(await resolvePrefs(user)), theme };
  await setCookiePrefs(prefs);
  if (user) await account("/me/preferences", prefs);
  revalidatePath("/", "layout");
}