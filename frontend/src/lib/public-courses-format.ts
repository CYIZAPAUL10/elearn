export function lessonsLabel(count: number): string {
  return `${count} ${count === 1 ? "lesson" : "lessons"}`;
}
/** "45 minutes", "1 hour", "1 hour 30 minutes". Null when no time is set. */
export function durationLabel(minutes: number | null | undefined): string | null {
  if (!minutes || minutes < 1) return null;
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = `${h} ${h === 1 ? "hour" : "hours"}`;
  return m === 0 ? hours : `${hours} ${m} ${m === 1 ? "minute" : "minutes"}`;
}