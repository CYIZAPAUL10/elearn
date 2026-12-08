export const WARN_AT_MS = [300_000, 120_000, 60_000] as const;

const pad = (n: number) => String(n).padStart(2, "0");

// For looking at: 12:34, or 1:02:03 when there are hours.
export function formatRemaining(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

// For listening to: "12 minutes and 34 seconds".
export function speakRemaining(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const parts: string[] = [];
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) parts.push(`${h} ${h === 1 ? "hour" : "hours"}`);
  if (m > 0) parts.push(`${m} ${m === 1 ? "minute" : "minutes"}`);
  if (sec > 0 || parts.length === 0) parts.push(`${sec} ${sec === 1 ? "second" : "seconds"}`);
  return parts.join(" and ");
}

// Which warning moments were passed between two readings of the time left.
export function crossedWarnings(previousMs: number, nowMs: number): number[] {
  return WARN_AT_MS.filter((w) => previousMs > w && nowMs <= w);
}