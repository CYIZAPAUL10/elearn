import { createHash, randomBytes } from "node:crypto";
import { env } from "../../config/env";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export const redirectUri = `${env.WEB_ORIGIN}/api/auth/google/callback`;

export function googleConfigured() {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export type GoogleProfile = { sub: string; email: string; name: string };

// state ties the callback to this browser (CSRF), nonce ties the ID token to
// this login (replay), and the PKCE verifier proves the same browser that
// started the flow finishes it.
export function newOAuthState() {
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const codeVerifier = randomBytes(48).toString("base64url");
  const codeChallenge = createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { state, nonce, codeVerifier, codeChallenge };
}

export function buildAuthUrl(p: {
  state: string;
  nonce: string;
  codeChallenge: string;
}) {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: p.state,
    nonce: p.nonce,
    code_challenge: p.codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

// Pure function so it can be unit-tested without calling Google.
export function validateClaims(
  c: Record<string, unknown>,
  expectedNonce: string,
  clientId: string,
  now = Date.now(),
): GoogleProfile {
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") {
    throw new Error("bad issuer");
  }
  if (c.aud !== clientId) throw new Error("bad audience");
  if (typeof c.exp !== "number" || c.exp * 1000 <= now) {
    throw new Error("token expired");
  }
  if (c.nonce !== expectedNonce) throw new Error("bad nonce");
  if (c.email_verified !== true && c.email_verified !== "true") {
    throw new Error("email not verified");
  }
  if (typeof c.sub !== "string" || typeof c.email !== "string") {
    throw new Error("missing claims");
  }
  return {
    sub: c.sub,
    email: c.email.toLowerCase(),
    name: typeof c.name === "string" ? c.name.trim().slice(0, 100) : "",
  };
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const part = jwt.split(".")[1];
  if (!part) throw new Error("malformed id_token");
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

export async function exchangeCode(
  code: string,
  codeVerifier: string,
  expectedNonce: string,
): Promise<GoogleProfile> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID ?? "",
      client_secret: env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`token endpoint returned ${res.status}`);

  const data = (await res.json()) as { id_token?: string };
  if (!data.id_token) throw new Error("no id_token returned");

  // The token came directly from Google's token endpoint over TLS, so the
  // signature check can be skipped (OIDC Core 3.1.3.7). The claims are checked.
  return validateClaims(
    decodeJwtPayload(data.id_token),
    expectedNonce,
    env.GOOGLE_CLIENT_ID ?? "",
  );
}