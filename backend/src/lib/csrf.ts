import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config/env";

// Bound to one session cookie value. Changing the session changes the token.
export function csrfTokenFor(sessionCookie: string): string {
  return createHmac("sha256", env.CSRF_SECRET)
    .update(sessionCookie)
    .digest("base64url");
}

export function isValidCsrfToken(sessionCookie: string, supplied: unknown): boolean {
  if (typeof supplied !== "string") return false;
  const a = Buffer.from(supplied);
  const b = Buffer.from(csrfTokenFor(sessionCookie));
  return a.length === b.length && timingSafeEqual(a, b);
}