export const QUOTA = { uploadsPerHour: 50, courseBytes: 2 * 1024 * 1024 * 1024 } as const;

export type QuotaCheck = { ok: true } | { ok: false; reason: string };

export function checkQuota(use: { uploadsLastHour: number; courseBytes: number }): QuotaCheck {
  if (use.uploadsLastHour >= QUOTA.uploadsPerHour) {
    return { ok: false, reason: "You have uploaded a lot in the last hour. Please wait a while and try again." };
  }
  if (use.courseBytes >= QUOTA.courseBytes) {
    return { ok: false, reason: "This course has reached its storage limit of 2 GB. Delete media you no longer use." };
  }
  return { ok: true };
}