import { NextResponse, type NextRequest } from "next/server";
import { API_KEY_HEADER, apiKeyHeaders } from "./lib/api-key";
// Browser calls to /api are passed on to the API by the rewrite in next.config.ts. This adds
// the website's key on the way, and drops any key a visitor tried to send.
function forwardToApi(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.delete(API_KEY_HEADER);
  for (const [name, value] of Object.entries(apiKeyHeaders())) headers.set(name, value);
  return NextResponse.next({ request: { headers } });
}

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) return forwardToApi(request);
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}' 'sha256-38RhXrc7EdReTKsOm23ZPOCUgniTUUcjky8QOOrQx6o='`}`,
    "img-src 'self' data: https://res.cloudinary.com",
    "font-src 'self'",
    "media-src 'self' https://res.cloudinary.com",
    `connect-src 'self' https://api.cloudinary.com${isDev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!isDev) directives.push("upgrade-insecure-requests");
  const csp = directives.join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    "/api/:path*",
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};