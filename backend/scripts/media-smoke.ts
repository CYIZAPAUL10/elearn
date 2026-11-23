import "dotenv/config";
import { readFileSync } from "node:fs";
import { env } from "../src/config/env";
import { db } from "../src/lib/db";
import { LIMITS, checkUploaded, signParams } from "../src/modules/media/cloudinary";
import { randomUUID } from "node:crypto";

// Usage: npx tsx scripts/media-smoke.ts C:\path\to\small.png
async function main() {
  const file = process.argv[2];
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = env;
  if (!file || !cloud || !key || !secret) throw new Error("Give a file path, and set the three CLOUDINARY_ values.");
  if (env.NODE_ENV === "production") throw new Error("Not for production.");

  const publicId = `elearn/smoke/${randomUUID()}`;
  const params = {
    allowed_formats: LIMITS.image.formats.join(","),
    public_id: publicId,
    timestamp: Math.floor(Date.now() / 1000),
  };
  const form = new FormData();
  for (const [k, v] of Object.entries({ ...params, api_key: key, signature: signParams(params, secret) })) {
    form.append(k, String(v));
  }
  form.append("file", new Blob([readFileSync(file)]), "upload");

  const up = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: form });
  console.log("upload status:", up.status);
  if (!up.ok) throw new Error(await up.text());

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloud}/resources/image/upload/${encodeURIComponent(publicId)}`,
    { headers: { authorization: "Basic " + Buffer.from(`${key}:${secret}`).toString("base64") } },
  );
  console.log("lookup status:", res.status);
  const info = (await res.json()) as Record<string, unknown>;
  console.log("verdict:", checkUploaded("image", info), "format:", info.format, "bytes:", info.bytes);

  // Clean up the test file.
  const del = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/resources/image/upload?public_ids[]=${encodeURIComponent(publicId)}`, {
    method: "DELETE",
    headers: { authorization: "Basic " + Buffer.from(`${key}:${secret}`).toString("base64") },
  });
  console.log("cleanup status:", del.status);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => db.$disconnect());