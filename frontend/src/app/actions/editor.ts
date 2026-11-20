"use server";

import { cookies } from "next/headers";
import { csrfTokenFor } from "@/lib/csrf";

// The token is bound to this session. It is given to the page that edits a lesson,
// so it can save with fetch(). It cannot be used without the session cookie.
export async function getEditorCsrfToken(): Promise<string | null> {
  const sid = (await cookies()).get("sid")?.value;
  return sid ? csrfTokenFor(sid) : null;
}