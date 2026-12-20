import { z } from "zod";
// The colours are fixed, and each one has strong contrast on white, so a design can never be unreadable.
export const ACCENTS = { navy: "#10173b", teal: "#0f5c5c", maroon: "#6b1d2a", charcoal: "#222222" } as const;
export const MAX_LOGOS = 4;
export const MAX_SIGNERS = 3;
const noControl = (v: string) =>
  ![...v].some((c) => {
    const n = c.charCodeAt(0);
    return n < 32 || n === 127;
  });
const clean = (min: number, max: number, what: string) =>
  z
    .string()
    .trim()
    .min(min, `Enter the ${what}.`)
    .max(max, `The ${what} can have at most ${max} characters.`)
    .refine(noControl, `The ${what} has characters that cannot be used.`);
export const logoSchema = z.object({
  assetId: z.uuid(),
  alt: clean(1, 120, "description of the logo"),
});
export const signerSchema = z.object({
  name: clean(1, 80, "signer's name"),
  title: clean(0, 80, "signer's job title").default(""),
  signatureAssetId: z.uuid().nullable().default(null),
  stampAssetId: z.uuid().nullable().default(null),
});
export const designSchema = z.object({
  layout: z.enum(["centred", "left"]).default("centred"),
  accent: z.enum(["navy", "teal", "maroon", "charcoal"]).default("navy"),
  title: clean(1, 80, "certificate title").default("Certificate of completion"),
  intro: clean(1, 120, "first line of wording").default("This certifies that"),
  body: clean(1, 120, "line before the course name").default("has completed the course"),
  // Empty means the course's normal title is shown.
  courseTitle: clean(0, 120, "course name").default(""),
  backgroundAssetId: z.uuid().nullable().default(null),
  logos: z.array(logoSchema).max(MAX_LOGOS, `Use at most ${MAX_LOGOS} logos.`).default([]),
  signers: z.array(signerSchema).max(MAX_SIGNERS, `Use at most ${MAX_SIGNERS} signers.`).default([]),
});
export type CertificateDesign = z.output<typeof designSchema>;
export type ImageRole = "background" | "logo" | "signature" | "stamp";
export const DEFAULT_DESIGN: CertificateDesign = designSchema.parse({});
// What was stored is read again with the same rules. Anything unreadable counts as "no design".
export function parseStoredDesign(value: unknown): CertificateDesign | null {
  if (value === null || value === undefined) return null;
  const r = designSchema.safeParse(value);
  return r.success ? r.data : null;
}
// Every picture the design uses, once each.
export function designAssetIds(d: CertificateDesign): string[] {
  const ids = [
    d.backgroundAssetId,
    ...d.logos.map((l) => l.assetId),
    ...d.signers.map((s) => s.signatureAssetId),
    ...d.signers.map((s) => s.stampAssetId),
  ].filter((x): x is string => typeof x === "string");
  return [...new Set(ids)];
}
export const imageKey = (role: ImageRole, assetId: string) => `${role}:${assetId}`;
const LABELS: Record<string, string> = {
  layout: "Layout",
  accent: "Colour",
  title: "Title",
  intro: "First line",
  body: "Second line",
  courseTitle: "Course name",
  backgroundAssetId: "Background picture",
  logos: "Logos",
  signers: "Signers",
};
// Plain-words problems for the person who is designing.
export function describeIssues(issues: { path: PropertyKey[]; message: string }[]): string[] {
  return issues.map((i) => {
    const [a, b] = i.path;
    if (a === "logos" && typeof b === "number") return `Logo ${b + 1}: ${i.message}`;
    if (a === "signers" && typeof b === "number") return `Signer ${b + 1}: ${i.message}`;
    const label = typeof a === "string" ? (LABELS[a] ?? a) : "Design";
    return `${label}: ${i.message}`;
  });
}