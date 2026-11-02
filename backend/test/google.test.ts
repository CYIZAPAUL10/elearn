import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { buildAuthUrl, newOAuthState, validateClaims } from "../src/modules/auth/google";

const CLIENT = "client-123.apps.googleusercontent.com";
const NONCE = "nonce-abc";
const NOW = 1_800_000_000_000;

function claims(overrides: Record<string, unknown> = {}) {
  return {
    iss: "https://accounts.google.com",
    aud: CLIENT,
    exp: NOW / 1000 + 600,
    nonce: NONCE,
    email_verified: true,
    sub: "1234567890",
    email: "Learner@Example.com",
    name: "  Test Learner ",
    ...overrides,
  };
}

describe("Google ID token claims", () => {
  it("accepts valid claims and normalises the email", () => {
    const p = validateClaims(claims(), NONCE, CLIENT, NOW);
    expect(p).toEqual({ sub: "1234567890", email: "learner@example.com", name: "Test Learner" });
  });
  it("rejects a wrong audience", () => {
    expect(() => validateClaims(claims({ aud: "other" }), NONCE, CLIENT, NOW)).toThrow();
  });
  it("rejects a wrong issuer", () => {
    expect(() => validateClaims(claims({ iss: "https://evil.example" }), NONCE, CLIENT, NOW)).toThrow();
  });
  it("rejects an expired token", () => {
    expect(() => validateClaims(claims({ exp: NOW / 1000 - 1 }), NONCE, CLIENT, NOW)).toThrow();
  });
  it("rejects a wrong nonce", () => {
    expect(() => validateClaims(claims({ nonce: "x" }), NONCE, CLIENT, NOW)).toThrow();
  });
  it("rejects an unverified email", () => {
    expect(() => validateClaims(claims({ email_verified: false }), NONCE, CLIENT, NOW)).toThrow();
  });
});

describe("Google authorization request", () => {
  it("uses state, nonce and PKCE with S256", () => {
    const o = newOAuthState();
    const url = new URL(buildAuthUrl(o));
    expect(url.searchParams.get("state")).toBe(o.state);
    expect(url.searchParams.get("nonce")).toBe(o.nonce);
    expect(url.searchParams.get("code_challenge")).toBe(o.codeChallenge);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(o.codeChallenge).not.toBe(o.codeVerifier);
  });
});

describe("Google callback guards", () => {
  it("treats a cancelled sign-in as cancelled", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "GET", url: "/api/auth/google/callback?error=access_denied" });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(`${env.WEB_ORIGIN}/login?error=google_cancelled`);
    await app.close();
  });
  it("refuses a callback without the state cookie", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "GET", url: "/api/auth/google/callback?code=abc&state=xyz" });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(`${env.WEB_ORIGIN}/login?error=google_failed`);
    await app.close();
  });
});