import path from "node:path";
import PDFDocument from "pdfkit";

// Embedded fonts are required for an accessible PDF: the built-in ones are not embedded.
const FONTS = path.resolve(__dirname, "../../../assets/fonts");
const REGULAR = path.join(FONTS, "NotoSans-Regular.ttf");
const BOLD = path.join(FONTS, "NotoSans-Bold.ttf");

export type CertificatePdfInput = {
  recipientName: string;
  courseTitle: string;
  organizationName: string;
  issuedAt: Date;
  verifyUrl: string | null;
};

// The tagging calls are newer than some type definitions, so they are used through this small shape.
type Tagged = {
  struct(type: string): { end(): void };
  addStructure(element: unknown): unknown;
  markContent(tag: string, options?: object): unknown;
  endMarkedContent(): unknown;
};

export const formatDate = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(d);

// A safe ASCII file name from a course title.
export function fileSlug(title: string): string {
  const s = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return s || "certificate";
}

export function renderCertificatePdf(input: CertificatePdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "A4",
        layout: "landscape",
        margin: 64,
        pdfVersion: "1.7",
        subset: "PDF/UA",
        tagged: true,
        displayTitle: true,
        lang: "en-US",
        info: {
          Title: `Certificate of completion: ${input.courseTitle}`,
          Author: input.organizationName,
          Subject: "Certificate of completion",
        },
      } as unknown as ConstructorParameters<typeof PDFDocument>[0]);
      const t = doc as unknown as Tagged;
      const chunks: Buffer[] = [];
      doc.on("data", (c: Buffer) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const root = t.struct("Document");
      t.addStructure(root);

      // The border is decoration, so it is marked as an artifact and screen readers skip it.
      t.markContent("Artifact", { type: "Layout" });
      doc.lineWidth(3).rect(28, 28, doc.page.width - 56, doc.page.height - 56).stroke("#1f3a5f");
      t.endMarkedContent();

      const say = (text: string, font: string, size: number, type: string, gap: number) => {
        doc.font(font).fontSize(size).fillColor("#111111");
        const options = { align: "center", structParent: root, structType: type };
        doc.text(text, options as unknown as Parameters<typeof doc.text>[1]);
        doc.moveDown(gap);
      };

      doc.y = 88;
      say("Certificate of completion", BOLD, 28, "H1", 1);
      say("This certifies that", REGULAR, 14, "P", 0.5);
      say(input.recipientName, BOLD, 26, "P", 0.5);
      say("has completed the course", REGULAR, 14, "P", 0.5);
      say(input.courseTitle, BOLD, 22, "P", 0.5);
      say(`Offered by ${input.organizationName}`, REGULAR, 14, "P", 0.8);
      say(`Date issued: ${formatDate(input.issuedAt)}`, REGULAR, 14, "P", 0.8);
      if (input.verifyUrl) {
        say(`You can check this certificate at: ${input.verifyUrl}`, REGULAR, 11, "P", 0);
      }

      root.end();
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}