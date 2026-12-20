// The certificate design, as the backend sends it. No server-only code, so pages and the studio can both use it.
export type Accent = "navy" | "teal" | "maroon" | "charcoal";
export type Layout = "centred" | "left";
export type CertificateDesign = {
  layout: Layout;
  accent: Accent;
  title: string;
  intro: string;
  body: string;
  // Empty means the course's normal title is used.
  courseTitle?: string;
  backgroundAssetId: string | null;
  logos: { assetId: string; alt: string }[];
  signers: { name: string; title: string; signatureAssetId: string | null; stampAssetId?: string | null }[];
};
// Addresses of the pictures, in the same order as the design's logos and signers.
export type DesignImages = { background: string | null; logos: (string | null)[]; signatures: (string | null)[]; stamps?: (string | null)[] };
export const MAX_LOGOS = 4;
export const MAX_SIGNERS = 3;
export const DEFAULT_DESIGN: CertificateDesign = {
  layout: "centred",
  accent: "navy",
  title: "Certificate of completion",
  intro: "This certifies that",
  body: "has completed the course",
  courseTitle: "",
  backgroundAssetId: null,
  logos: [],
  signers: [],
};
export const NO_IMAGES: DesignImages = { background: null, logos: [], signatures: [] };
export const ACCENT_LABEL: Record<Accent, string> = {
  navy: "Navy",
  teal: "Teal",
  maroon: "Maroon",
  charcoal: "Charcoal",
};
export const LAYOUT_LABEL: Record<Layout, string> = {
  centred: "Centred",
  left: "Left-aligned",
};