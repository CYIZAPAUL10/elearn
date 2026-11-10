import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { db } from "../../lib/db";
import { env } from "../../config/env";
import { setSessionCookie } from "./auth.plugin";
import {
  buildAuthUrl,
  exchangeCode,
  googleConfigured,
  newOAuthState,
} from "./google";
import { createSession } from "./session.service";
import { audit } from "../../lib/audit";
import { autoJoinOrganizationId } from "../orgs/autojoin";

const OAUTH_COOKIE = "g_oauth";
const OAUTH_PATH = "/api/auth/google";

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function encode(data: { state: string; nonce: string; codeVerifier: string }) {
  return Buffer.from(JSON.stringify(data)).toString("base64url");
}

function decode(raw: string) {
  const data = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  if (
    typeof data?.state !== "string" ||
    typeof data?.nonce !== "string" ||
    typeof data?.codeVerifier !== "string"
  ) {
    throw new Error("bad cookie");
  }
  return data as { state: string; nonce: string; codeVerifier: string };
}

export async function googleRoutes(app: FastifyInstance) {
  app.get(
    "/auth/google/start",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (_req, reply) => {
      if (!googleConfigured()) {
        return reply.redirect(`${env.WEB_ORIGIN}/login?error=google_unavailable`);
      }
      const o = newOAuthState();
      reply.setCookie(OAUTH_COOKIE, encode(o), {
        httpOnly: true,
        sameSite: "lax", // sent when Google sends the browser back
        secure: env.NODE_ENV === "production",
        path: OAUTH_PATH,
        maxAge: 10 * 60,
      });
      return reply.redirect(buildAuthUrl(o));
    },
  );

  // This GET creates a session, which is normally something we avoid on GET.
  // OAuth requires it, and the state value plus the cookie protect it.
  app.get(
    "/auth/google/callback",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const fail = (code: string) => {
        reply.clearCookie(OAUTH_COOKIE, { path: OAUTH_PATH });
        return reply.redirect(`${env.WEB_ORIGIN}/login?error=${code}`);
      };

      const q = req.query as { code?: string; state?: string; error?: string };
      if (q.error) return fail("google_cancelled");

      const raw = req.cookies[OAUTH_COOKIE];
      if (!raw || !q.code || !q.state) return fail("google_failed");

      let saved: ReturnType<typeof decode>;
      try {
        saved = decode(raw);
      } catch {
        return fail("google_failed");
      }
      if (!safeEqual(saved.state, q.state)) return fail("google_failed");

      let profile: Awaited<ReturnType<typeof exchangeCode>>;
      try {
        profile = await exchangeCode(q.code, saved.codeVerifier, saved.nonce);
      } catch (err) {
        req.log.warn({ err }, "google sign-in failed");
        return fail("google_failed");
      }

      const identity = await db.authIdentity.findUnique({
        where: {
          provider_providerSubject: {
            provider: "google",
            providerSubject: profile.sub,
          },
        },
        include: { user: true },
      });

      let user = identity?.user ?? null;

      if (!user) {
        // Do not merge with an existing account that has the same email:
        // password registration does not verify email yet.
        const existing = await db.user.findUnique({
          where: { email: profile.email },
        });
        if (existing) return fail("google_email_exists");

        try {
          user = await db.user.create({
            data: {
              displayName: profile.name || profile.email.split("@")[0],
              organizationId: (await autoJoinOrganizationId()) ?? undefined,
              email: profile.email,
              roles: { create: { role: "learner" } },
              identities: {
                create: { provider: "google", providerSubject: profile.sub },
              },
            },
          });
        } catch (err) {
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === "P2002"
          ) {
            return fail("google_failed");
          }
          throw err;
        }
      }

      if (user.status !== "active") return fail("google_failed");

      await db.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
      const token = await createSession(user.id, req.headers["user-agent"]);
      setSessionCookie(reply, token);
      reply.clearCookie(OAUTH_COOKIE, { path: OAUTH_PATH });
      return reply.redirect(`${env.WEB_ORIGIN}/dashboard`);
    },
  );
}