import { db } from "../../lib/db";
import { hashToken } from "./session.service";

export const LOCK_AFTER_FAILURES = 5;
export const WINDOW_MINUTES = 15;
export const LOCK_MINUTES = 15;

// Hashed, so the table holds no email addresses. Unknown accounts get a row too.
export function throttleKey(identifier: string) {
  return hashToken(identifier.trim().toLowerCase());
}

export function describeWait(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  return minutes <= 1 ? "1 minute" : `${minutes} minutes`;
}

export async function secondsLocked(key: string): Promise<number> {
  const row = await db.loginThrottle.findUnique({ where: { identifier: key } });
  if (!row?.lockedUntil) return 0;
  const ms = row.lockedUntil.getTime() - Date.now();
  return ms > 0 ? Math.ceil(ms / 1000) : 0;
}

// One atomic statement, so parallel attempts cannot slip past the counter.
export async function recordFailure(key: string) {
  await db.$executeRaw`
    INSERT INTO login_throttle (identifier, failures, first_failure_at)
    VALUES (${key}, 1, now())
    ON CONFLICT (identifier) DO UPDATE SET
      failures = CASE
        WHEN login_throttle.first_failure_at < now() - (${WINDOW_MINUTES}::int * interval '1 minute') THEN 1
        ELSE login_throttle.failures + 1 END,
      first_failure_at = CASE
        WHEN login_throttle.first_failure_at < now() - (${WINDOW_MINUTES}::int * interval '1 minute') THEN now()
        ELSE login_throttle.first_failure_at END,
      locked_until = CASE
        WHEN login_throttle.first_failure_at >= now() - (${WINDOW_MINUTES}::int * interval '1 minute')
          AND login_throttle.failures + 1 >= ${LOCK_AFTER_FAILURES}::int
        THEN now() + (${LOCK_MINUTES}::int * interval '1 minute')
        ELSE NULL END`;
}

export async function clearFailures(key: string) {
  await db.loginThrottle.deleteMany({ where: { identifier: key } });
}