import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../../config/env";
import { db } from "../../lib/db";
import { NOT_FOUND, findManageableCourse, parseId } from "../content/access";
import { LIMITS, checkUploaded, mediaUrl, signParams, type Kind } from "./cloudinary";
// Copy the `staff` preHandler import and definition from the top of structure.routes.ts.
import { staff } from "../content/structure.routes";
import { requireAuth } from "../auth/auth.plugin";
import { MAX_DESCRIPTION_CHARS, MAX_TRANSCRIPT_CHARS, validateVtt } from "./video";
import { formatMatches, headBytes, sniff } from "./sniff";
import { checkQuota } from "./quota";
import { coverUrlsFor } from "./cover";
import { discardRefused } from "./cleanup-db";

  const detailsBody = z.object({
    captions: z.string().max(500_000).optional(),
    transcript: z.string().max(MAX_TRANSCRIPT_CHARS).optional(),
    audioDescription: z.enum(["text_alternative", "not_needed"]).nullable().optional(),
    visualDescription: z.string().max(MAX_DESCRIPTION_CHARS).optional(),
  });

  // The ready videos of a course, with what each one still lacks, for the editor.
  
export async function mediaRoutes(app: FastifyInstance) {
    // Addresses of the ready images of a course, so the editor can show images already in a lesson.
  app.get("/courses/:courseId/media/images", { preHandler: staff, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
    const cfg = configured();
    if (!cfg) return { images: {} };
    const course = await findManageableCourse(req.auth!.user, (req.params as { courseId?: string }).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const assets = await db.mediaAsset.findMany({
      where: { courseId: course.id, kind: "image", status: "ready" },
      take: 500,
    });
    const images: Record<string, string> = {};
    for (const a of assets) images[a.id] = mediaUrl(cfg.cloud, "image", a.publicId, a.format);
    return { images };
  });
  
  app.post(
    "/courses/:courseId/media/sign",
    { preHandler: staff, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const cfg = configured();
      if (!cfg) return reply.code(503).send({ error: "media_unavailable" });
      const course = await findManageableCourse(req.auth!.user, (req.params as { courseId?: string }).courseId);
      if (!course) return reply.code(404).send(NOT_FOUND);
      const body = signBody.safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "validation_failed" });

      const [uploadsLastHour, used] = await Promise.all([
        db.mediaAsset.count({
          where: { uploadedBy: req.auth!.user.id, createdAt: { gte: new Date(Date.now() - 3_600_000) } },
        }),
        db.mediaAsset.aggregate({ where: { courseId: course.id, status: "ready" }, _sum: { bytes: true } }),
      ]);
      const quota = checkQuota({ uploadsLastHour, courseBytes: used._sum.bytes ?? 0 });
      if (!quota.ok) return reply.code(429).send({ error: "quota_exceeded", message: quota.reason });

      const kind: Kind = body.data.kind;
      const publicId = `elearn/${course.id}/${randomUUID()}`;
      const params = {
        allowed_formats: LIMITS[kind].formats.join(","),
        public_id: publicId,
        timestamp: Math.floor(Date.now() / 1000),
      };
      await db.mediaAsset.create({ data: { courseId: course.id, uploadedBy: req.auth!.user.id, kind, publicId } });
      return {
        uploadUrl: `https://api.cloudinary.com/v1_1/${cfg.cloud}/${kind}/upload`,
        fields: { ...params, api_key: cfg.key, signature: signParams(params, cfg.secret) },
        maxBytes: LIMITS[kind].maxBytes,
      };
    },
  );

  // The cover picture of a course: one of its own ready images, shown on cards and course pages.
  app.get("/courses/:courseId/cover", { preHandler: staff, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req, reply) => {
    const course = await findManageableCourse(req.auth!.user, (req.params as { courseId?: string }).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const urls = await coverUrlsFor([{ id: course.id, coverAssetId: course.coverAssetId }]);
    const url = urls.get(course.id);
    return { cover: url && course.coverAssetId ? { assetId: course.coverAssetId, url } : null };
  });
  // Sets the cover to a ready image of this course, or clears it with { assetId: null }.
  app.put("/courses/:courseId/cover", { preHandler: staff, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const course = await findManageableCourse(req.auth!.user, (req.params as { courseId?: string }).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const body = coverBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "validation_failed" });
    if (body.data.assetId !== null) {
      const asset = await db.mediaAsset.findFirst({
        where: { id: body.data.assetId, courseId: course.id, kind: "image", status: "ready" },
        select: { id: true },
      });
      if (!asset) return reply.code(404).send(NOT_FOUND);
    }
    await db.course.update({ where: { id: course.id }, data: { coverAssetId: body.data.assetId } });
    return { ok: true };
  });
  app.post("/courses/:courseId/media/confirm", { preHandler: staff }, async (req, reply) => {
    const cfg = configured();
    if (!cfg) return reply.code(503).send({ error: "media_unavailable" });
    const course = await findManageableCourse(req.auth!.user, (req.params as { courseId?: string }).courseId);
    if (!course || !parseId(course.id)) return reply.code(404).send(NOT_FOUND);
    const body = confirmBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "validation_failed" });

    const asset = await db.mediaAsset.findFirst({ where: { publicId: body.data.publicId, courseId: course.id } });
    if (!asset) return reply.code(404).send(NOT_FOUND);

    // Ask Cloudinary, not the browser, what was really stored.
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cfg.cloud}/resources/${asset.kind}/upload/${encodeURIComponent(asset.publicId)}`,
      { headers: { authorization: "Basic " + Buffer.from(`${cfg.key}:${cfg.secret}`).toString("base64") } },
    ).catch(() => null);
    if (!res || !res.ok) return reply.code(422).send({ error: "upload_not_found", message: "The upload did not arrive. Please try again." });
    const info = (await res.json()) as Record<string, unknown>;

    const verdict = checkUploaded(asset.kind as Kind, info);
    if (!verdict.ok) {
            await discardRefused(asset);
      return reply.code(422).send({ error: "file_refused", message: verdict.reason });
    }
        // Trust the bytes, not the name or the reported type.
    const head = await headBytes(mediaUrl(cfg.cloud, asset.kind as Kind, asset.publicId, String(info.format).toLowerCase()));
    if (!head) {
      return reply.code(422).send({ error: "upload_not_checked", message: "We could not check the file. Please try again." });
    }
    if (!formatMatches(String(info.format), sniff(head))) {
            await discardRefused(asset);
      return reply.code(422).send({ error: "file_refused", message: "The contents of this file do not match its type, so it was refused." });
    }
    const ready = await db.mediaAsset.update({
      where: { id: asset.id },
      data: {
        status: "ready",
        format: String(info.format).toLowerCase(),
        bytes: Number(info.bytes),
        width: typeof info.width === "number" ? info.width : null,
        height: typeof info.height === "number" ? info.height : null,
        duration: asset.kind === "video" && typeof info.duration === "number" ? info.duration : null,
      },
    });
    return { asset: { id: ready.id, kind: ready.kind, url: mediaUrl(cfg.cloud, ready.kind as Kind, ready.publicId, ready.format) } };
  });
  app.get("/courses/:courseId/media/videos", { preHandler: staff }, async (req, reply) => {
    const cfg = configured();
    const course = await findManageableCourse(req.auth!.user, (req.params as { courseId?: string }).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const rows = await db.mediaAsset.findMany({
      where: { courseId: course.id, kind: "video", status: "ready" },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return {
      videos: rows.map((v) => ({
        id: v.id,
        url: cfg ? mediaUrl(cfg.cloud, "video", v.publicId, v.format) : null,
        captions: v.captions ?? "",
        transcript: v.transcript ?? "",
        audioDescription: v.audioDescription,
        visualDescription: v.visualDescription ?? "",
      })),
    };
  });

  // Captions, transcript and the visual description of one video.
  app.post("/courses/:courseId/media/:assetId/details", { preHandler: staff }, async (req, reply) => {
    const p = req.params as { courseId?: string; assetId?: string };
    const course = await findManageableCourse(req.auth!.user, p.courseId);
    const assetId = parseId(p.assetId);
    if (!course || !assetId) return reply.code(404).send(NOT_FOUND);
    const asset = await db.mediaAsset.findFirst({
      where: { id: assetId, courseId: course.id, kind: "video", status: "ready" },
    });
    if (!asset) return reply.code(404).send(NOT_FOUND);
    const body = detailsBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "validation_failed" });

    const d = body.data;
    if (d.captions && d.captions.trim() !== "") {
      const v = validateVtt(d.captions);
      if (!v.ok) return reply.code(400).send({ error: "validation_failed", fields: { captions: [v.reason] } });
    }
    if (d.audioDescription === "text_alternative" && (d.visualDescription ?? asset.visualDescription ?? "").trim() === "") {
      return reply.code(400).send({
        error: "validation_failed",
        fields: { visualDescription: ["Describe what the video shows that is not spoken."] },
      });
    }
    await db.mediaAsset.update({
      where: { id: asset.id },
      data: {
        ...(d.captions !== undefined ? { captions: d.captions.trim() === "" ? null : d.captions } : {}),
        ...(d.transcript !== undefined ? { transcript: d.transcript.trim() === "" ? null : d.transcript } : {}),
        ...(d.audioDescription !== undefined ? { audioDescription: d.audioDescription } : {}),
        ...(d.visualDescription !== undefined
          ? { visualDescription: d.visualDescription.trim() === "" ? null : d.visualDescription }
          : {}),
      },
    });
    return { ok: true };
  });

  // Captions for the player. Same origin, so the <track> element and the CSP accept them.
  app.get("/courses/:courseId/videos/:assetId/captions.vtt", { preHandler: requireAuth }, async (req, reply) => {
    const p = req.params as { courseId?: string; assetId?: string };
    const user = req.auth!.user;
    const courseId = parseId(p.courseId);
    const assetId = parseId(p.assetId);
    if (!courseId || !assetId) return reply.code(404).send(NOT_FOUND);

    const isStaff = user.roles.includes("instructor") || user.roles.includes("admin");
    const allowed =
      (isStaff && (await findManageableCourse(user, courseId))) ||
      (await db.course.findFirst({
        where: { id: courseId, state: "published", enrollments: { some: { userId: user.id, status: "active" } } },
      }));
    if (!allowed) return reply.code(404).send(NOT_FOUND);

    const asset = await db.mediaAsset.findFirst({
      where: { id: assetId, courseId, kind: "video", status: "ready" },
      select: { captions: true },
    });
    if (!asset?.captions) return reply.code(404).send(NOT_FOUND);
    return reply
      .header("content-type", "text/vtt; charset=utf-8")
      .header("cache-control", "private, no-store")
      .header("x-content-type-options", "nosniff")
      .send(asset.captions);
  });
const signBody = z.object({ kind: z.enum(["image", "video"]) });
const coverBody = z.object({ assetId: z.uuid().nullable() });
const confirmBody = z.object({ publicId: z.string().min(1).max(200) });

function configured() {
  const { CLOUDINARY_CLOUD_NAME: c, CLOUDINARY_API_KEY: k, CLOUDINARY_API_SECRET: s } = env;
  return c && k && s ? { cloud: c, key: k, secret: s } : null;
}

}