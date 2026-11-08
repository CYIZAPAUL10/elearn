import "server-only";
import { createHmac } from "node:crypto";

// Same algorithm as the backend. Only the Next.js server and the API know the secret.
export function csrfTokenFor(sessionCookie: string): string {
  const secret = process.env.CSRF_SECRET;
  if (!secret) throw new Error("CSRF_SECRET is not set");
  return createHmac("sha256", secret).update(sessionCookie).digest("base64url");
}