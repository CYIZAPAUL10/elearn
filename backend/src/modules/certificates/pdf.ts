import path from "node:path";
import PDFDocument from "pdfkit";
import { ACCENTS, imageKey, type CertificateDesign } from "./design";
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
  // Without a design the certificate keeps its original plain look.
  design?: CertificateDesign | null;
  // Picture bytes, keyed as design.ts imageKey() says.
  images?: Map<string, Buffer>;
};
type Struct = { add(child: unknown): unknown; end(): void };
// The tagging calls are newer than some type definitions, so they are used through this small shape.
type Tagged = {
  struct(type: string, options?: object, children?: unknown): Struct;
  addStructure(element: unknown): unknown;
  markContent(tag: string, options?: object): unknown;
  endMarkedContent(): unknown;
};
type Doc = InstanceType<typeof PDFDocument>;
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
const opt = (o: object) => o as never;
function drawDesigned(
  doc: Doc,
  t: Tagged,
  root: Struct,
  input: CertificatePdfInput,
  design: CertificateDesign,
  images: Map<string, Buffer>,
) {
  const W = doc.page.width;
  const H = doc.page.height;
  const accent = ACCENTS[design.accent];
  const align = design.layout === "left" ? "left" : "center";
  const shownCourse = (design as { courseTitle?: string }).courseTitle?.trim() || input.courseTitle;
  // Border, background and the reading panel are decoration, so screen readers skip them.
  t.markContent("Artifact", { type: "Layout" });
  const bg = design.backgroundAssetId ? images.get(imageKey("background", design.backgroundAssetId)) : undefined;
  if (bg) {
    try {
      doc.image(bg, 0, 0, { width: W, height: H });
    } catch {
      // A picture that cannot be read is left out.
    }
  }
  doc.lineWidth(3).rect(28, 28, W - 56, H - 56).stroke(accent);
  t.endMarkedContent();
  // Logos in a row at the top. Each one is a figure with its description.
  const logos = design.logos
    .map((l) => ({ l, buf: images.get(imageKey("logo", l.assetId)) }))
    .filter((x): x is { l: (typeof design.logos)[number]; buf: Buffer } => x.buf !== undefined);
  let y = 80;
  if (logos.length > 0) {
    const slotW = 120;
    const slotH = 56;
    const gap = (logos.length >= 4 ? 70 : 150);
    const total = logos.length * slotW + (logos.length - 1) * gap;
    let x = design.layout === "left" ? 64 : (W - total) / 2;
    for (const { l, buf } of logos) {
      const cx = x;
      root.add(
        t.struct("Figure", { alt: l.alt }, () => {
          try {
            doc.image(buf, cx, 62, { fit: [slotW, slotH], align: "center", valign: "center" });
          } catch {
            // A picture that cannot be read is left out.
          }
        }),
      );
      x += slotW + gap;
    }
    y = 62 + slotH + 18;
  }
  const say = (text: string, font: string, size: number, type: string, gap: number, color = "#111111") => {
    doc.font(font).fontSize(size).fillColor(color);
    doc.text(text, opt({ align, structParent: root, structType: type }));
    doc.moveDown(gap);
  };
  doc.x = 64;
  doc.y = y;
  say(design.title, BOLD, 26, "H1", 0.6, accent);
  say(design.intro, REGULAR, 13, "P", 0.4);
  say(input.recipientName, BOLD, 24, "P", 0.4, accent);
  say(design.body, REGULAR, 13, "P", 0.4);
  say(shownCourse, BOLD, 20, "P", 0.4);
  say(`Offered by ${input.organizationName}`, REGULAR, 13, "P", 0.5);
  say(`Date issued: ${formatDate(input.issuedAt)}`, REGULAR, 13, "P", 0.5);
  if (input.verifyUrl) say(`You can check this certificate at: ${input.verifyUrl}`, REGULAR, 10, "P", 0);
  // Signers along the bottom: picture, a line, then name and job title.
  const n = design.signers.length;
  if (n > 0) {
    doc.page.margins.bottom = 0; // never let the signatures start a second page
    const gap = 24;
    const colW = (W - 128 - (n - 1) * gap) / n;
    const top = Math.min(Math.max(doc.y + 24, H - 170), H - 125);
    design.signers.forEach((s, i) => {
      const cx = 64 + i * (colW + gap);
      const sig = s.signatureAssetId ? images.get(imageKey("signature", s.signatureAssetId)) : undefined;
      const stampBuf = s.stampAssetId ? images.get(imageKey("stamp", s.stampAssetId)) : undefined;
      const stampW = stampBuf ? 64 : 0;
      const fitSize = (buf: Buffer, maxW: number, maxH: number) => {
        try {
          const im = (doc as unknown as { openImage(b: Buffer): { width: number; height: number } }).openImage(buf);
          const k = Math.min(maxW / im.width, maxH / im.height);
          return { w: im.width * k, h: im.height * k };
        } catch {
          return { w: maxW, h: maxH };
        }
      };
      const sigSize = sig ? fitSize(sig, stampBuf ? colW - stampW - 8 : colW, 48) : { w: 0, h: 0 };
      const stampSize = stampBuf ? fitSize(stampBuf, stampW, 64) : { w: 0, h: 0 };
      const pairW = sigSize.w + (sig && stampBuf ? 8 : 0) + stampSize.w;
      const startX = cx + (colW - pairW) / 2;
      if (sig) {
        root.add(
          t.struct("Figure", { alt: `Signature of ${s.name}` }, () => {
            try {
              doc.image(sig, startX, top, { fit: [sigSize.w, 48], valign: "bottom" });
            } catch {
              // A picture that cannot be read is left out.
            }
          }),
        );
      }
      t.markContent("Artifact", { type: "Layout" });
      doc.lineWidth(1).moveTo(cx + 10, top + 54).lineTo(cx + colW - 10, top + 54).stroke("#111111");
      t.endMarkedContent();
      if (stampBuf) {
        root.add(
          t.struct("Figure", { alt: `Stamp of ${s.name}` }, () => {
            try {
              doc.image(stampBuf, startX + sigSize.w + (sig ? 8 : 0), top - 10, { fit: [stampSize.w, 64], valign: "bottom" });
            } catch {
              // A picture that cannot be read is left out.
            }
          }),
        );
      }
      doc.font(BOLD).fontSize(12).fillColor("#111111");
      doc.text(s.name, cx, top + 60, opt({ width: colW, align: "center", structParent: root, structType: "P" }));
      if (s.title) {
        doc.font(REGULAR).fontSize(11).fillColor("#111111");
        doc.text(s.title, cx, doc.y, opt({ width: colW, align: "center", structParent: root, structType: "P" }));
      }
    });
  }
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
      if (input.design) {
        drawDesigned(doc, t, root, input, input.design, input.images ?? new Map());
        root.end();
        doc.end();
        return;
      }
      // The original plain certificate, for certificates issued before designs existed.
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