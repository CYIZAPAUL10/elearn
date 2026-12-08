// Plain helpers with no server-only code, so they can be tested and used anywhere.
export const VERIFY_CODE = /^[A-Za-z0-9_-]{20,64}$/;

// Dates are shown in UTC so the same certificate shows the same day to everyone.
export function formatIssued(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));
}

export function verifyUrl(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, "")}/verify/${code}`;
}