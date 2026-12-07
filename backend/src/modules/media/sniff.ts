export type Sniffed = "jpg" | "png" | "gif" | "webp" | "mp4" | "mov" | "webm";

const at = (b: Uint8Array, offset: number, text: string) =>
  [...text].every((c, i) => b[offset + i] === c.charCodeAt(0));

// What the first bytes of a file say it is, whatever its name or reported type.
export function sniff(b: Uint8Array): Sniffed | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && at(b, 1, "PNG") && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (at(b, 0, "GIF87a") || at(b, 0, "GIF89a")) return "gif";
  if (at(b, 0, "RIFF") && at(b, 8, "WEBP")) return "webp";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";
  if (at(b, 4, "ftyp")) return at(b, 8, "qt  ") ? "mov" : "mp4";
  return null;
}

// Does the type Cloudinary reports agree with the real contents?
export function formatMatches(declared: string, sniffed: Sniffed | null): boolean {
  if (!sniffed) return false;
  const d = declared.toLowerCase() === "jpeg" ? "jpg" : declared.toLowerCase();
  if ((sniffed === "mp4" || sniffed === "mov") && (d === "mp4" || d === "mov")) return true;
  return d === sniffed;
}

// Reads only the first 32 bytes, even if the server ignores the Range header.
export async function headBytes(url: string): Promise<Uint8Array | null> {
  const res = await fetch(url, { headers: { range: "bytes=0-31" } }).catch(() => null);
  if (!res || !(res.ok || res.status === 206) || !res.body) return null;
  const reader = res.body.getReader();
  const out = new Uint8Array(32);
  let n = 0;
  while (n < 32) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    const take = Math.min(value.length, 32 - n);
    out.set(value.subarray(0, take), n);
    n += take;
  }
  await reader.cancel().catch(() => undefined);
  return out.subarray(0, n);
}