import "server-only";
import { cookies } from "next/headers";
import { DEFAULT_PREFS, PREFS_COOKIE, parsePrefs, serializePrefs, type Prefs } from "./prefs";

export async function getCookiePrefs(): Promise<Prefs> {
  const raw = (await cookies()).get(PREFS_COOKIE)?.value;
  return raw ? parsePrefs(raw) : DEFAULT_PREFS;
}

export async function setCookiePrefs(prefs: Prefs) {
  (await cookies()).set(PREFS_COOKIE, serializePrefs(prefs), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function clearCookiePrefs() {
  (await cookies()).delete(PREFS_COOKIE);
}

// A signed-in person's saved settings win. Otherwise this device's cookie, then the defaults.
export async function resolvePrefs(user: { preferences?: unknown } | null): Promise<Prefs> {
  return user?.preferences ? parsePrefs(user.preferences) : getCookiePrefs();
}