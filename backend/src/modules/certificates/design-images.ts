import { env } from "../../config/env";
import { db } from "../../lib/db";
import { designAssetIds, imageKey, type CertificateDesign, type ImageRole } from "./design";
type Target = "pdf" | "web";
// A PDF can hold only JPEG and PNG, so Cloudinary converts. Logos and signatures stay PNG to keep transparency.
const TRANSFORM: Record<Target, Record<ImageRole, string>> = {
  pdf: {
    background: "c_fill,w_1754,h_1240,q_80,f_jpg",
    logo: "c_limit,w_480,h_240,f_png",
    signature: "c_limit,w_600,h_240,f_png",
    stamp: "c_limit,w_480,h_480,f_png",
  },
  web: {
    background: "c_fill,w_1200,h_850,q_auto,f_auto",
    logo: "c_limit,w_480,h_240,q_auto,f_auto",
    signature: "c_limit,w_600,h_240,q_auto,f_auto",
    stamp: "c_limit,w_480,h_480,q_auto,f_auto",
  },
};
export function designImageUrl(cloud: string, publicId: string, role: ImageRole, target: Target): string {
  return `https://res.cloudinary.com/${cloud}/image/upload/${TRANSFORM[target][role]}/${publicId}`;
}
// Only ready images of this same course count.
async function publicIdsFor(courseId: string, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await db.mediaAsset.findMany({
    where: { id: { in: ids }, courseId, kind: "image", status: "ready" },
    select: { id: true, publicId: true },
  });
  return new Map(rows.map((r) => [r.id, r.publicId]));
}
export type WebImages = { background: string | null; logos: (string | null)[]; signatures: (string | null)[]; stamps: (string | null)[] };
// Addresses the browser can show, in the same order as the design's logos and signers.
export async function webImageUrls(courseId: string, design: CertificateDesign): Promise<WebImages> {
  const cloud = env.CLOUDINARY_CLOUD_NAME;
  const pub = cloud ? await publicIdsFor(courseId, designAssetIds(design)) : new Map<string, string>();
  const url = (role: ImageRole, id: string | null) => {
    const p = id ? pub.get(id) : undefined;
    return cloud && p ? designImageUrl(cloud, p, role, "web") : null;
  };
  return {
    background: url("background", design.backgroundAssetId),
    logos: design.logos.map((l) => url("logo", l.assetId)),
    signatures: design.signers.map((s) => url("signature", s.signatureAssetId)),
    stamps: design.signers.map((s) => url("stamp", s.stampAssetId)),
  };
}
const MAX_BYTES = 6_000_000;
async function download(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > MAX_BYTES ? null : buf;
  } catch {
    return null;
  }
}
// The pictures as bytes, for the PDF. A picture that cannot be fetched is left out; the certificate still renders.
export async function fetchDesignImages(courseId: string, design: CertificateDesign): Promise<Map<string, Buffer>> {
  const out = new Map<string, Buffer>();
  const cloud = env.CLOUDINARY_CLOUD_NAME;
  if (!cloud) return out;
  const pub = await publicIdsFor(courseId, designAssetIds(design));
  const wanted: { role: ImageRole; id: string }[] = [];
  if (design.backgroundAssetId) wanted.push({ role: "background", id: design.backgroundAssetId });
  for (const l of design.logos) wanted.push({ role: "logo", id: l.assetId });
  for (const s of design.signers) if (s.signatureAssetId) wanted.push({ role: "signature", id: s.signatureAssetId });
  for (const s of design.signers) if (s.stampAssetId) wanted.push({ role: "stamp", id: s.stampAssetId });
  const unique = [...new Map(wanted.map((w) => [imageKey(w.role, w.id), w])).values()];
  await Promise.all(
    unique.map(async (w) => {
      const p = pub.get(w.id);
      if (!p) return;
      const buf = await download(designImageUrl(cloud, p, w.role, "pdf"));
      if (buf) out.set(imageKey(w.role, w.id), buf);
    }),
  );
  return out;
}