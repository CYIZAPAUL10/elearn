import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { env } from "../../config/env";
import { audit } from "../../lib/audit";
import { requireAuth } from "../auth/auth.plugin";
import { requireRole } from "../auth/policy";
import { NOT_FOUND } from "../content/access";
import { CONSENT_VERSION, loadSummary, readProfile, saveProfile, withdrawProfile } from "./at.service";
import { parseKeys } from "./keys";
import { AT_OPTIONS, cleanSelection } from "./options";

// While the switch is off every route behaves as if it did not exist.
async function featureOn(_req: FastifyRequest, reply: FastifyReply) {
  if (!env.AT_OPT_IN_ENABLED) return reply.code(404).send(NOT_FOUND);
}

const body = z.object({ selection: z.array(z.string()).max(20), agree: z.literal(true) });
const LIMIT = { rateLimit: { max: 10, timeWindow: "1 minute" } };

export async function atRoutes(app: FastifyInstance) {
  const keys = env.AT_OPT_IN_ENABLED ? parseKeys(env.AT_ENCRYPTION_KEYS) : [];

  app.get("/me/at-profile", { preHandler: [requireAuth, featureOn] }, async (req) => {
    const profile = await readProfile(req.auth!.user.id, keys);
    return {
      options: AT_OPTIONS.map((o) => ({ id: o.id, label: o.label })),
      consentVersion: CONSENT_VERSION,
      profile: profile
        ? { selection: profile.selection, consentAt: profile.consentAt.toISOString(), version: profile.version }
        : null,
    };
  });

  // Saving is the agreement. It needs "agree: true" and a valid set of choices.
  app.post("/me/at-profile", { preHandler: [requireAuth, featureOn], config: LIMIT }, async (req, reply) => {
    const parsed = body.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_request", message: "Agreement is needed to save your choices." });
    }
    const selection = cleanSelection(parsed.data.selection);
    if (!selection) {
      return reply.code(400).send({
        error: "invalid_request",
        message: "Choose at least one option. \u201CI do not use assistive technology\u201D cannot be combined with other choices.",
      });
    }
    const userId = req.auth!.user.id;
    const { created } = await saveProfile(userId, selection, keys);
    await audit({
      actorId: userId,
      action: created ? "at.consent_given" : "at.consent_updated",
      entityType: "user",
      entityId: userId,
      metadata: { version: CONSENT_VERSION },
    });
    return { saved: true };
  });

  app.post("/me/at-profile/withdraw", { preHandler: [requireAuth, featureOn], config: LIMIT }, async (req) => {
    const userId = req.auth!.user.id;
    const withdrawn = await withdrawProfile(userId);
    if (withdrawn) {
      await audit({ actorId: userId, action: "at.consent_withdrawn", entityType: "user", entityId: userId });
    }
    return { withdrawn };
  });

  // Totals for admins. Small groups are hidden. There is no per-person view.
  app.get("/orgs/current/at-summary", { preHandler: [requireRole("admin"), featureOn] }, async (req, reply) => {
    const orgId = req.auth!.user.organizationId;
    if (!orgId) return reply.code(403).send({ error: "forbidden" });
    return loadSummary(orgId, keys);
  });
}