import { createHash } from "node:crypto";

export const LIMITS = {
  image: { maxBytes: 5 * 1024 * 1024, formats: ["jpg", "jpeg", "png", "webp", "gif"] },
  video: { maxBytes: 200 * 1024 * 1024, formats: ["mp4", "webm", "mov"] },
} as const;
export type Kind = keyof typeof LIMITS;

// Cloudinary signs the sorted "key=value" pairs joined by "&", with the secret appended, using SHA-1.
export function signParams(params: Record<string, string | number>, secret: string): string {
  const text = Object.keys(params)
    .filter((k) => params[k] !== "" && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(text + secret).digest("hex");
}

export type Checked = { ok: true } | { ok: false; reason: string };

// What Cloudinary itself reports about the stored file.
export function checkUploaded(kind: Kind, info: { format?: unknown; bytes?: unknown; resource_type?: unknown }): Checked {
  const lim = LIMITS[kind];
  if (info.resource_type !== kind) return { ok: false, reason: "The file is not a " + kind + "." };
  if (typeof info.format !== "string" || !(lim.formats as readonly string[]).includes(info.format.toLowerCase())) {
    return { ok: false, reason: `This file type is not allowed. Allowed: ${lim.formats.join(", ")}.` };
  }
  if (typeof info.bytes !== "number" || info.bytes <= 0 || info.bytes > lim.maxBytes) {
    return { ok: false, reason: `The file is too large. The limit is ${Math.round(lim.maxBytes / 1048576)} MB.` };
  }
  return { ok: true };
}

export function mediaUrl(cloud: string, kind: Kind, publicId: string, format: string): string {
  return `https://res.cloudinary.com/${cloud}/${kind}/upload/${publicId}.${format}`;
}

// Deletes a stored file. True when it is gone, including when it was already gone.
export async function destroyAsset(
  cfg: { cloud: string; key: string; secret: string },
  kind: Kind,
  publicId: string,
): Promise<boolean> {
  const params = { invalidate: "true", public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
    const form = new URLSearchParams({
    invalidate: params.invalidate,
    public_id: params.public_id,
    timestamp: String(params.timestamp),
    api_key: cfg.key,
    signature: signParams(params, cfg.secret),
  });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloud}/${kind}/destroy`, {
    method: "POST",
    body: form,
  }).catch(() => null);
  if (!res || !res.ok) return false;
  const out = (await res.json().catch(() => null)) as { result?: string } | null;
  return out?.result === "ok" || out?.result === "not found";
}// The cover picture of a course: cropped to 16:9, compressed, in the best format for the browser.
export function coverUrl(cloud: string, publicId: string): string {
  return `https://res.cloudinary.com/${cloud}/image/upload/c_fill,g_auto,w_800,h_450,q_auto,f_auto/${publicId}`;
}