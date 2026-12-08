export const GRACE_MS = 15_000;

export type TimedAttempt = { deadline: Date | null; extended: boolean };
export type Phase = "untimed" | "open" | "grace" | "expired";

// What the server's clock says about an attempt. An attempt with an extension is never closed by the clock.
export function phaseOf(a: TimedAttempt, now: Date): Phase {
  if (!a.deadline) return "untimed";
  const t = now.getTime();
  const d = a.deadline.getTime();
  if (t <= d || a.extended) return "open";
  return t <= d + GRACE_MS ? "grace" : "expired";
}

// Doubles the time limit, counted from when the attempt started.
export const extendedDeadline = (startedAt: Date, limitMinutes: number): Date =>
  new Date(startedAt.getTime() + 2 * limitMinutes * 60_000);

export function canExtend(a: TimedAttempt, now: Date): boolean {
  const phase = phaseOf(a, now);
  return a.deadline !== null && !a.extended && (phase === "open" || phase === "grace");
}

// Submitted well after the (extended) deadline.
export function isLate(a: { deadline: Date | null; submittedAt: Date | null }): boolean {
  return !!a.deadline && !!a.submittedAt && a.submittedAt.getTime() > a.deadline.getTime() + GRACE_MS;
}

// The server submitted it when time ran out: it records the deadline itself as the submission time.
export function isTimedOut(a: { deadline: Date | null; submittedAt: Date | null }): boolean {
  return !!a.deadline && !!a.submittedAt && a.submittedAt.getTime() === a.deadline.getTime();
}