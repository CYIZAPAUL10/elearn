import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, PDFName } from "pdf-lib";

type Cert = {
  file: string;
  learnerName: string;
  course: string;
  ngo: string;
  date: string;
  code: string;
};

const CERTS: Cert[] = [
  {
    file: "cert-normal.pdf",
    learnerName: "Amara Uwimana",
    course: "Digital Skills for Employment",
    ngo: "Inclusion Rwanda",
    date: "30 October 2026",
    code: "CERT-7F3A-92B1-C4D8",
  },
  {
    file: "cert-long-name.pdf",
    learnerName:
      "María José Fernández-Villalobos de la Cruz y Montenegro-Hernández",
    course:
      "Introduction to Accessible Communication and Assistive Technology for Community Organisations",
    ngo: "Inclusion Rwanda",
    date: "30 October 2026",
    code: "CERT-1B2C-3D4E-5F60",
  },
  {
    file: "cert-non-latin.pdf",
    learnerName: "王小明 / Αλέξανδρος Παπαδόπουλος",
    course: "Digital Skills for Employment",
    ngo: "Inclusion Rwanda",
    date: "30 October 2026",
    code: "CERT-AAAA-BBBB-CCCC",
  },
];

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function certificateHtml(c: Cert) {
  const e = escapeHtml;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Certificate of completion: ${e(c.learnerName)}, ${e(c.course)}</title>
  <style>
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Segoe UI", Arial, "Noto Sans", "Microsoft YaHei", sans-serif;
      color: #1a1a1a;
    }
    main {
      margin: 1.5cm;
      padding: 1.5cm;
      border: 0.3cm double #1a1a1a;
      min-height: 17.5cm;
    }
    h1 { font-size: 30pt; margin: 0 0 0.8cm; text-align: center; }
    p { font-size: 14pt; line-height: 1.5; text-align: center; margin: 0.3cm 0; }
    .name {
      font-size: 26pt;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .course { font-size: 18pt; font-weight: 600; overflow-wrap: anywhere; }
    dl { margin: 1cm auto 0; max-width: 16cm; font-size: 12pt; }
    dt { font-weight: 700; margin-top: 0.3cm; }
    dd { margin: 0; overflow-wrap: anywhere; }
  </style>
</head>
<body>
  <main>
    <h1>Certificate of completion</h1>
    <p>This certifies that</p>
    <p class="name">${e(c.learnerName)}</p>
    <p>has successfully completed the course</p>
    <p class="course">${e(c.course)}</p>
    <dl>
      <dt>Issued by</dt><dd>${e(c.ngo)}</dd>
      <dt>Date of completion</dt><dd>${e(c.date)}</dd>
      <dt>Certificate ID</dt><dd>${e(c.code)}</dd>
    </dl>
  </main>
</body>
</html>`;
}

async function inspect(filePath: string) {
  const bytes = await readFile(filePath);
  const doc = await PDFDocument.load(bytes);
  const cat = doc.catalog;

  const get = (key: string) => cat.get(PDFName.of(key));
  return {
    title: doc.getTitle() ?? "(none)",
    language: get("Lang")?.toString() ?? "(none)",
    markedAsTagged: get("MarkInfo")?.toString() ?? "(none)",
    hasStructureTree: cat.has(PDFName.of("StructTreeRoot")),
    displayDocTitle: get("ViewerPreferences")?.toString() ?? "(none)",
    pages: doc.getPageCount(),
  };
}

async function main() {
  const outDir = path.join(__dirname, "..", "out");
  await mkdir(outDir, { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage();

  for (const cert of CERTS) {
    await page.setContent(certificateHtml(cert), { waitUntil: "load" });
    const filePath = path.join(outDir, cert.file);
    await page.pdf({
      path: filePath,
      format: "A4",
      landscape: true,
      printBackground: true,
      tagged: true,
      outline: true,
    });
    console.log(`\n${cert.file}`);
    console.table(await inspect(filePath));
  }

  await browser.close();
  console.log(`\nFiles are in: ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});