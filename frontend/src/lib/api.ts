import "server-only";
import { cookies, headers } from "next/headers";
import { apiKeyHeaders } from "./api-key";
import { csrfTokenFor } from "./csrf";

const BASE = process.env.BACKEND_URL ?? "http://localhost:4000";
const ORIGIN = process.env.WEB_ORIGIN ?? "http://localhost:3000";

export async function apiFetch(path: string, init: RequestInit = {}) {
  const cookieHeader = (await cookies()).toString();
  // The visitor's address, so rate limits count each person and not the whole website.
  const visitor = (await headers()).get("x-forwarded-for");
  return fetch(`${BASE}/api${path}`, {
    ...init,
    headers: {
      ...(visitor ? { "x-forwarded-for": visitor } : {}),
      ...init.headers,
      ...apiKeyHeaders(),
      cookie: cookieHeader,
    },
    cache: "no-store",
  });
}

// State-changing calls from the Next.js server to the backend. Sends the Origin
// header the backend requires, forwards the visitor's session cookie plus the
// CSRF token for that session, and forwards the visitor's IP so rate limits
// apply per person instead of to the Next.js server as a whole.
export async function apiSend(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
) {
  const forwarded = (await headers()).get("x-forwarded-for");
  const jar = await cookies();
  const reqHeaders: Record<string, string> = {
    origin: ORIGIN,
    cookie: jar.toString(),
    ...apiKeyHeaders(),
  };
  const sid = jar.get("sid")?.value;
  if (sid) reqHeaders["x-csrf-token"] = csrfTokenFor(sid);
  if (body !== undefined) reqHeaders["content-type"] = "application/json";
  if (forwarded) reqHeaders["x-forwarded-for"] = forwarded;

  return fetch(`${BASE}/api${path}`, {
    method,
    headers: reqHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
}

export function apiPost(path: string, body?: unknown) {
  return apiSend("POST", path, body);
}