import type { VideoInfo } from "../content/checker";
import { db as prisma } from "../../lib/db";

export const MAX_VTT_CHARS = 500_000;
export const MAX_CUES = 5000;
export const MAX_TRANSCRIPT_CHARS = 200_000;
export const MAX_DESCRIPTION_CHARS = 5_000;

const TIME = String.raw`(?:\d{2,}:)?[0-5]\d:[0-5]\d\.\d{3}`;
const TIMING = new RegExp(`^${TIME}\\s+-->\\s+${TIME}(?:\\s.*)?$`);

export type VttCheck = { ok: true; cues: number } | { ok: false; reason: string; line?: number };

// A caption file is plain text shown by the browser's own player. We check its shape, not every detail.
export function validateVtt(text: string): VttCheck {
  if (text.length > MAX_VTT_CHARS) return { ok: false, reason: "The caption file is too large." };
  const lines = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  if (!/^WEBVTT(?:[ \t].*)?$/.test(lines[0] ?? "")) {
    return { ok: false, reason: "A caption file must start with the line WEBVTT.", line: 1 };
  }
  let cues = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes("-->")) continue;
    if (!TIMING.test(line.trim())) {
      return {
        ok: false,
        line: i + 1,
        reason: `Line ${i + 1}: this timing line is not valid. Use a form like 00:00:01.000 --> 00:00:03.500. Found: ${line.trim().slice(0, 60)}`,
      };
    }
    cues += 1;
  }
  if (cues === 0) return { ok: false, reason: "The caption file has no captions in it." };
  if (cues > MAX_CUES) return { ok: false, reason: `A caption file can have at most ${MAX_CUES} captions.` };
  return { ok: true, cues };
}

export type VideoRow = {
  captions: string | null;
  transcript: string | null;
  audioDescription: string | null;
  visualDescription: string | null;
};

// What the publish checker needs to know about one video.
export function toVideoInfo(row: VideoRow): VideoInfo {
  let audioDescription: VideoInfo["audioDescription"] = null;
  if (row.audioDescription === "not_needed") audioDescription = "not_needed";
  if (row.audioDescription === "text_alternative" && (row.visualDescription ?? "").trim() !== "") {
    audioDescription = "text_alternative";
  }
  return {
    hasCaptions: (row.captions ?? "").trim() !== "",
    hasTranscript: (row.transcript ?? "").trim() !== "",
    audioDescription,
  };
}

// For the publish gate and the per-lesson check: every ready video of a course, keyed by id.
export async function loadVideoInfo(
  _db: unknown,
  courseId: string,
): Promise<Record<string, VideoInfo>> {
  const rows = await prisma.mediaAsset.findMany({ where: { courseId, kind: "video", status: "ready" }, take: 500 });
  return Object.fromEntries(rows.map((r) => [r.id, toVideoInfo(r)]));
}