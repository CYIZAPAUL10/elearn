import Fastify from "fastify";
import cookie from "@fastify/cookie";
import securityPlugin from "./plugins/security";
import authPlugin from "./modules/auth/auth.plugin";
import { authRoutes } from "./modules/auth/auth.routes";
import { googleRoutes } from "./modules/auth/google.routes";
import { resetRoutes } from "./modules/auth/reset.routes";
import { healthRoutes } from "./modules/health/health.routes";
import { bulkImportRoutes } from "./modules/orgs/bulk-imports.routes";
import { invitationRoutes } from "./modules/orgs/invitations.routes";
import { membersRoutes } from "./modules/orgs/members.routes";
import { membershipRoutes } from "./modules/orgs/membership.routes";
import { courseRoutes } from "./modules/content/courses.routes";
import { publicCourseRoutes } from "./modules/content/public.routes";
import { structureRoutes } from "./modules/content/structure.routes";
import { learningRoutes } from "./modules/learning/learning.routes";
import { preferenceRoutes } from "./modules/preferences/preferences.routes";
import { mediaRoutes } from "./modules/media/media.routes";
import { quizRoutes } from "./modules/quizzes/quiz.routes";
import { learnerQuizRoutes } from "./modules/quizzes/learner.routes";
import { certificateRoutes } from "./modules/certificates/certificates.routes";
import { enrollmentRoutes } from "./modules/content/enrollments.routes";
import { reportRoutes } from "./modules/reports/reports.routes";
import { atRoutes } from "./modules/at/at.routes";
import { accountRoutes } from "./modules/account/account.routes";
import { requireAccessKey } from "./lib/access-key";
import { serializeRequest } from "./lib/log-redact";
import { env } from "./config/env";

type HttpError = { statusCode?: number; code?: string; message?: string };

export function buildApp(options: { logLevel?: string } = {}) {
  // trustProxy: requests arrive through the Next.js proxy, so the client IP
  // comes from X-Forwarded-For. In production the API must not be reachable
  // from the internet directly, or this header could be spoofed.
  // trustProxy: requests arrive through the website's proxy, so the client IP comes
  // from X-Forwarded-For. It trusts only TRUST_PROXY_HOPS proxies, counted from the
  // API's own connection, so a visitor cannot invent their own address.
  const app = Fastify({
    logger: { level: options.logLevel ?? "info", serializers: { req: serializeRequest } },
        trustProxy: (_address: string, hop: number) => hop < env.TRUST_PROXY_HOPS,
  });

  // Accept POSTs with no body or an unknown content type (for example logout).
  app.addContentTypeParser("*", (_req, _payload, done) => done(null, undefined));

  // Generic errors: no stack traces or internals for users (security gate area 9).
  app.setErrorHandler((error, req, reply) => {
    const err = error as HttpError;
    const status =
      err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;

    if (status >= 500) {
      req.log.error(error);
      return reply.code(500).send({
        error: "internal_error",
        message: "Something went wrong. Please try again.",
        correlationId: req.id,
      });
    }
    return reply.code(status).send({
      error: err.code ?? "request_error",
      message: err.message ?? "The request could not be processed.",
    });
  });

  requireAccessKey(app, env.API_ACCESS_KEY); // first, so refused calls do no other work
  app.register(cookie);
  app.register(securityPlugin);
  app.register(authPlugin);

  // Every API route lives under /api so the Next.js proxy can forward it.
  app.register(healthRoutes, { prefix: "/api" });
  app.register(authRoutes, { prefix: "/api" });
  app.register(googleRoutes, { prefix: "/api" });
  app.register(resetRoutes, { prefix: "/api" });
  app.register(invitationRoutes, { prefix: "/api" });
  app.register(membershipRoutes, { prefix: "/api" });
  app.register(membersRoutes, { prefix: "/api" });
  app.register(bulkImportRoutes, { prefix: "/api" });
  app.register(courseRoutes, { prefix: "/api" });
  app.register(publicCourseRoutes, { prefix: "/api" });
  app.register(structureRoutes, { prefix: "/api" });
  app.register(learningRoutes, { prefix: "/api" });
  app.register(preferenceRoutes, { prefix: "/api" });
  app.register(mediaRoutes, { prefix: "/api" });
  app.register(quizRoutes, { prefix: "/api" });
  app.register(learnerQuizRoutes, { prefix: "/api" });
  app.register(certificateRoutes, { prefix: "/api" });
  app.register(enrollmentRoutes, { prefix: "/api" });
  app.register(reportRoutes, { prefix: "/api" });
  app.register(atRoutes, { prefix: "/api" });
  app.register(accountRoutes, { prefix: "/api" });
  return app;
}
