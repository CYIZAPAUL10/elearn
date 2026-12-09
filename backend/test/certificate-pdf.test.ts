import { describe, expect, it } from "vitest";
import { fileSlug, renderCertificatePdf } from "../src/modules/certificates/pdf";

const base = {
  recipientName: "Ève Mukamana",
  courseTitle: "Plain-language safety",
  organizationName: "Example NGO",
  issuedAt: new Date("2026-12-08T10:00:00Z"),
  verifyUrl: `https://learn.example.org/verify/${"A".repeat(32)}`,
};

describe("certificate PDF", () => {
  it("is a tagged PDF/UA file with a title, a language and embedded fonts", async () => {
    const pdf = (await renderCertificatePdf(base)).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf).toMatch(/\/MarkInfo/);
    expect(pdf).toMatch(/\/StructTreeRoot/);
    expect(pdf).toMatch(/\/Lang\s*\(en-US\)/);
    expect(pdf).toMatch(/\/DisplayDocTitle\s+true/);
    expect(pdf).toMatch(/\/FontFile2/);
    expect(pdf).not.toMatch(/Helvetica/);
  });

  it("stays on one page with a long name and course title", async () => {
    const pdf = (
      await renderCertificatePdf({ ...base, recipientName: "N".repeat(60), courseTitle: "C".repeat(120) })
    ).toString("latin1");
    expect(pdf.match(/\/Type\s*\/Page(?!s)/g)).toHaveLength(1);
  });

  it("makes a safe file name", () => {
    expect(fileSlug("Santé & sécurité: niveau 1!")).toBe("Sante-securite-niveau-1");
    expect(fileSlug("???")).toBe("certificate");
    expect(fileSlug("x".repeat(200)).length).toBeLessThanOrEqual(60);
  });
});