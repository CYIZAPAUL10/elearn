export type AtOption = { id: string; label: string };

export type AtProfileView = {
  options: AtOption[];
  consentVersion: string;
  profile: { selection: string[]; consentAt: string; version: string } | null;
};

export type AtSummary = {
  min: number;
  total: number | null;
  options: { id: string; label: string; count: number | null }[];
};

// A hidden number is never shown as zero.
export function countLabel(count: number | null, min: number): string {
  return count === null ? `fewer than ${min}` : String(count);
}