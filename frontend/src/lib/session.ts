import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { apiFetch } from "./api";

export type CurrentUser = {
  id: string;
  displayName: string;
  roles: string[];
  organizationId: string | null;
  preferences: unknown; // saved display settings, or null
  mustChangePassword?: boolean; // true while a temporary password is in use
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  try {
    const res = await apiFetch("/auth/me");
    if (!res.ok) return null;
    const data = (await res.json()) as {
      user: Omit<CurrentUser, "preferences">;
      preferences?: unknown;
    };
    return { ...data.user, preferences: data.preferences ?? null };
  } catch {
    return null;
  }
});

// The backend sets the session cookie on its own response. Copy the value to
// the visitor's browser (HttpOnly, so JavaScript can never read it).
export async function relaySessionCookie(res: Response) {
  const sid = res.headers
    .getSetCookie()
    .map((c) => /^sid=([^;]*)/.exec(c)?.[1])
    .find(Boolean);
  if (!sid) return false;

  (await cookies()).set("sid", sid, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60, // the backend enforces the real expiry
  });
  return true;
}

export type CurrentOrganization = { id: string; name: string };

export const getOrganization = cache(
  async (): Promise<CurrentOrganization | null> => {
    try {
      const res = await apiFetch("/orgs/current");
      if (!res.ok) return null;
      const data = (await res.json()) as {
        organization: CurrentOrganization | null;
      };
      return data.organization;
    } catch {
      return null;
    }
  },
);