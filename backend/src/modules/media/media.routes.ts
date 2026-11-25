import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../../config/env";
import { db } from "../../lib/db";
import { NOT_FOUND, findManageableCourse, parseId } from "../content/access";
import { LIMITS, checkUploaded, mediaUrl, signParams, type Kind } from "./cloudinary";
// Copy the `staff` preHandler import and definition from the top of structure.routes.ts.
import { staff } from "../content/structure.routes";

const signBody = z.object({ kind: z.enum(["image", "video"]) });
const confirmBody = z.object({ publicId: z.string().min(1).max(200) });

function configured() {
  const { CLOUDINARY_CLOUD_NAME: c, CLOUDINARY_API_KEY: k, CLOUDINARY_API_SECRET: s } = env;
  return c && k && s ? { cloud: c, key: k, secret: s } : null;
}

export async function mediaRoutes(app: FastifyInstance) {
    // Addresses of the ready images of a course, so the editor can show images already in a lesson.
  app.get("/courses/:courseId/media/images", { preHandler: staff }, async (req, reply) => {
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
  app.post("/courses/:courseId/media/sign", { preHandler: staff }, async (req, reply) => {
    const cfg = configured();
    if (!cfg) return reply.code(503).send({ error: "media_unavailable" });
    const course = await findManageableCourse(req.auth!.user, (req.params as { courseId?: string }).courseId);
    if (!course) return reply.code(404).send(NOT_FOUND);
    const body = signBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "validation_failed" });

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
      await db.mediaAsset.delete({ where: { id: asset.id } });
      return reply.code(422).send({ error: "file_refused", message: verdict.reason });
    }
    const ready = await db.mediaAsset.update({
      where: { id: asset.id },
      data: {
        status: "ready",
        format: String(info.format).toLowerCase(),
        bytes: Number(info.bytes),
        width: typeof info.width === "number" ? info.width : null,
        height: typeof info.height === "number" ? info.height : null,
      },
    });
    return { asset: { id: ready.id, kind: ready.kind, url: mediaUrl(cfg.cloud, ready.kind as Kind, ready.publicId, ready.format) } };
  });
}