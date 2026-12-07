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
   if (!sign.ok) {
    const e = (await sign.json().catch(() => ({}))) as { message?: string };
    return { ok: false, message: e.message ?? "The upload could not be started." };
  }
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

export const VIDEO_LIMIT = { maxBytes: 200 * 1024 * 1024, types: ["video/mp4", "video/webm", "video/quicktime"] };

export function checkVideoFile(file: { size: number; type: string }): string | null {
  if (!VIDEO_LIMIT.types.includes(file.type)) return "Choose an MP4, WebM or MOV video.";
  if (file.size <= 0) return "This file is empty.";
  if (file.size > VIDEO_LIMIT.maxBytes) return "This video is larger than 200 MB. Choose a smaller one.";
  return null;
}

export async function uploadVideo(args: { courseId: string; csrfToken: string; file: File }): Promise<UploadResult> {
  const problem = checkVideoFile(args.file);
  if (problem) return { ok: false, message: problem };
  const headers = { "content-type": "application/json", "x-csrf-token": args.csrfToken };

  let sign: Response;
  try {
    sign = await fetch(`/api/courses/${args.courseId}/media/sign`, {
      method: "POST", credentials: "same-origin", headers, body: JSON.stringify({ kind: "video" }),
    });
  } catch {
    return { ok: false, message: "We could not reach the server. Please try again." };
  }
  if (sign.status === 503) return { ok: false, message: "Video upload is not set up yet." };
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
  if (!up.ok) {
    const body = (await up.json().catch(() => null)) as { error?: { message?: string } } | null;
    return { ok: false, message: body?.error?.message ?? "The video was not accepted. Try a smaller file." };
  }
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
  if (!done.ok || !data.asset) return { ok: false, message: data.message ?? "The video could not be checked." };
  return { ok: true, assetId: data.asset.id, url: data.asset.url };
}

export type VideoDetails = {
  captions: string;
  transcript: string;
  audioDescription: "text_alternative" | "not_needed";
  visualDescription: string;
};

export type DetailsResult = { ok: true } | { ok: false; message: string; fields?: Record<string, string[]> };

export async function saveVideoDetails(args: {
  courseId: string;
  assetId: string;
  csrfToken: string;
  details: VideoDetails;
}): Promise<DetailsResult> {
  try {
    const res = await fetch(`/api/courses/${args.courseId}/media/${args.assetId}/details`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-csrf-token": args.csrfToken },
      body: JSON.stringify(args.details),
    });
    if (res.ok) return { ok: true };
    const data = (await res.json().catch(() => ({}))) as { fields?: Record<string, string[]> };
    return { ok: false, message: "The video details were not accepted.", fields: data.fields };
  } catch {
    return { ok: false, message: "We could not reach the server. Please try again." };
  }
}

export async function fetchVideos(courseId: string) {
  try {
    const res = await fetch(`/api/courses/${courseId}/media/videos`, { credentials: "same-origin" });
    if (!res.ok) return null;
    return ((await res.json()) as { videos?: { id: string; captions: string; transcript: string; audioDescription: string | null; visualDescription: string }[] }).videos ?? [];
  } catch {
    return null;
  }
}