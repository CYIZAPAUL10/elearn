import { describe, expect, it } from "vitest";
import {
  DEFAULT_DESIGN,
  MAX_LOGOS,
  MAX_SIGNERS,
  designAssetIds,
  designSchema,
  parseStoredDesign,
} from "../src/modules/certificates/design";
import { imageKey } from "../src/modules/certificates/design";
import { renderCertificatePdf } from "../src/modules/certificates/pdf";
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
// A 1 by 1 pixel PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
);
describe("the certificate design", () => {
  it("fills in every default", () => {
    expect(DEFAULT_DESIGN).toMatchObject({
      layout: "centred",
      accent: "navy",
      title: "Certificate of completion",
      backgroundAssetId: null,
      logos: [],
      signers: [],
    });
  });
  it("tidies text and refuses bad values", () => {
    expect(designSchema.parse({ title: "  Well done  " }).title).toBe("Well done");
    expect(designSchema.safeParse({ title: "" }).success).toBe(false);
    expect(designSchema.safeParse({ title: "Line one\nLine two" }).success).toBe(false);
    expect(designSchema.safeParse({ accent: "pink" }).success).toBe(false);
    expect(designSchema.safeParse({ layout: "diagonal" }).success).toBe(false);
  });
  it("limits logos and signers, and needs a description for each logo", () => {
    const logo = { assetId: A, alt: "Partner logo" };
    expect(designSchema.safeParse({ logos: Array(MAX_LOGOS).fill(logo) }).success).toBe(true);
    expect(designSchema.safeParse({ logos: Array(MAX_LOGOS + 1).fill(logo) }).success).toBe(false);
    expect(designSchema.safeParse({ logos: [{ assetId: A, alt: "" }] }).success).toBe(false);
    const signer = { name: "A. Person", title: "Director" };
    expect(designSchema.safeParse({ signers: Array(MAX_SIGNERS).fill(signer) }).success).toBe(true);
    expect(designSchema.safeParse({ signers: Array(MAX_SIGNERS + 1).fill(signer) }).success).toBe(false);
    expect(designSchema.safeParse({ signers: [{ name: "", title: "x" }] }).success).toBe(false);
  });
  it("lists each picture once", () => {
    const d = designSchema.parse({
      backgroundAssetId: A,
      logos: [{ assetId: B, alt: "b" }, { assetId: B, alt: "b again" }],
      signers: [{ name: "N", signatureAssetId: C }, { name: "M" }],
    });
    expect(designAssetIds(d).sort()).toEqual([A, B, C].sort());
  });
  it("treats anything unreadable as no design", () => {
    expect(parseStoredDesign(null)).toBeNull();
    expect(parseStoredDesign("nonsense")).toBeNull();
    expect(parseStoredDesign({ accent: "pink" })).toBeNull();
    expect(parseStoredDesign({})).toEqual(DEFAULT_DESIGN);
  });
});
describe("the designed certificate PDF", () => {
  const base = {
    recipientName: "Alex Example",
    courseTitle: "A course with a rather long title to check the wrapping of lines",
    organizationName: "Example organisation",
    issuedAt: new Date("2026-12-19T10:00:00Z"),
    verifyUrl: "https://example.test/verify/abc",
  };
  it("makes a PDF from the default design, with no pictures", async () => {
    const pdf = await renderCertificatePdf({ ...base, design: DEFAULT_DESIGN });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });
  it("makes a PDF with a background, logos, signatures and the left layout", async () => {
    const design = designSchema.parse({
      layout: "left",
      accent: "maroon",
      backgroundAssetId: A,
      logos: [{ assetId: B, alt: "Partner one" }, { assetId: B, alt: "Partner two" }],
      signers: [
        { name: "A. Person", title: "Director", signatureAssetId: C },
        { name: "B. Person", title: "Head of training" },
        { name: "C. Person" },
      ],
    });
    const images = new Map<string, Buffer>([
      [imageKey("background", A), PNG],
      [imageKey("logo", B), PNG],
      [imageKey("signature", C), PNG],
    ]);
    const pdf = await renderCertificatePdf({ ...base, design, images });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2000);
  });
  it("keeps the original plain certificate when there is no design", async () => {
    const pdf = await renderCertificatePdf(base);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});