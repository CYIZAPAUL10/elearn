export const IMAGE_LIMIT = { maxBytes: 5 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp", "image/gif"] };

// Checked before anything is sent. The server checks again, because this can be bypassed.
export function checkImageFile(file: { size: number; type: string }): string | null {
  if (!IMAGE_LIMIT.types.includes(file.type)) return "Choose a JPG, PNG, WebP or GIF image.";
  if (file.size <= 0) return "This file is empty.";
  if (file.size > IMAGE_LIMIT.maxBytes) return "This image is larger than 5 MB. Choose a smaller one.";
  return null;
}

export type UploadResult =
  | { ok: true; assetId: string; url: string }
  | { ok: false; message: string };

export async function uploadImage(args: { courseId: string; csrfToken: string; file: File }): Promise<UploadResult> {
  const problem = checkImageFile(args.file);
  if (problem) return { ok: false, message: problem };
  const headers = { "content-type": "application/json", "x-csrf-token": args.csrfToken };

  let sign: Response;
  try {
    sign = await fetch(`/api/courses/${args.courseId}/media/sign`, {
      method: "POST", credentials: "same-origin", headers, body: JSON.stringify({ kind: "image" }),
    });
  } catch {
    return { ok: false, message: "We could not reach the server. Please try again." };
  }
  if (sign.status === 503) return { ok: false, message: "Image upload is not set up yet." };
  if (!sign.ok) return { ok: false, message: "The upload could not be started." };
  const s = (await sign.json()) as { uploadUrl: string; fields: Record<string, string | number> };

  const form = new FormData();
  for (const [k, v] of Object.entries(s.fields)) form.append(k, String(v));
  form.append("file", args.file);
  let up: Response;
  try {
    up = await fetch(s.uploadUrl, { method: "POST", body: form });
  } catch {
    return { ok: false, message: "The upload was interrupted. Check your connection and try again." };
  }
  if (!up.ok) return { ok: false, message: "The image was not accepted. Try a different file." };
  const uploaded = (await up.json().catch(() => null)) as { public_id?: string } | null;
  if (!uploaded?.public_id) return { ok: false, message: "The upload did not finish. Please try again." };

  let done: Response;
  try {
    done = await fetch(`/api/courses/${args.courseId}/media/confirm`, {
      method: "POST", credentials: "same-origin", headers, body: JSON.stringify({ publicId: uploaded.public_id }),
    });
  } catch {
    return { ok: false, message: "We could not confirm the upload. Please try again." };
  }
  const data = (await done.json().catch(() => ({}))) as { asset?: { id: string; url: string }; message?: string };
  if (!done.ok || !data.asset) return { ok: false, message: data.message ?? "The image could not be checked." };
  return { ok: true, assetId: data.asset.id, url: data.asset.url };
}