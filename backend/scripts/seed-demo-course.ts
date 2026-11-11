import "dotenv/config";
import type { Prisma } from "@prisma/client";
import { env } from "../src/config/env";
import { db } from "../src/lib/db";
import { evaluateCourse } from "../src/modules/content/publish.service";

const t = (text: string, marks?: unknown[]) => (marks ? { type: "text", text, marks } : { type: "text", text });
const p = (...c: unknown[]) => ({ type: "paragraph", content: c });
const li = (text: string) => ({ type: "listItem", content: [p(t(text))] });

const lessons = [
  {
    title: "Welcome to the course",
    body: { type: "doc", content: [
      { type: "heading", attrs: { level: 2 }, content: [t("What you will learn")] },
      p(t("In this course you learn to use a screen reader to read the web. Take your time. Nothing is timed.")),
      { type: "bulletList", content: [li("Move around a page by headings"), li("Read a list"), li("Read a table")] },
      { type: "heading", attrs: { level: 2 }, content: [t("How to get help")] },
      p(t("Read the "), t("guide to keyboard shortcuts", [{ type: "link", attrs: { href: "https://webaim.org/articles/screenreader_testing/" } }]), t(" if you get stuck.")),
    ] },
  },
  {
    title: "Reading a table",
    body: { type: "doc", content: [
      { type: "heading", attrs: { level: 2 }, content: [t("A simple table")] },
      p(t("The table below lists three screen readers.")),
      { type: "table", content: [
        { type: "tableRow", content: ["Name", "System", "Cost"].map((h) => ({ type: "tableHeader", content: [p(t(h))] })) },
        ...[["NVDA", "Windows", "Free"], ["JAWS", "Windows", "Paid"], ["VoiceOver", "Apple", "Free"]].map((row) => ({
          type: "tableRow", content: row.map((c) => ({ type: "tableCell", content: [p(t(c))] })),
        })),
      ] },
      { type: "heading", attrs: { level: 3 }, content: [t("Tip")] },
      { type: "callout", content: [p(t("Press "), t("Ctrl", [{ type: "bold" }]), t(" to stop the speech at any time."))] },
    ] },
  },
  {
    title: "Practice",
    body: { type: "doc", content: [
      { type: "heading", attrs: { level: 2 }, content: [t("Try it yourself")] },
      { type: "orderedList", content: [li("Open a news website"), li("List the headings"), li("Jump to the first heading")] },
      { type: "blockquote", content: [p(t("The power of the Web is in its universality."))] },
    ] },
  },
];

async function main() {
  if (env.NODE_ENV === "production") throw new Error("Refusing to seed demo data in production.");
  if (process.env.ALLOW_E2E_SEED !== "1") throw new Error("Set ALLOW_E2E_SEED=1 to confirm this is a development database.");

  const admin = await db.user.findUnique({ where: { email: "e2e-admin@example.test" } });
  if (!admin?.organizationId) throw new Error("Run npm run seed:e2e first.");

  await db.course.deleteMany({ where: { title: "Demo: Reading the web with a screen reader" } });
  const course = await db.course.create({
    data: {
      organizationId: admin.organizationId,
      title: "Demo: Reading the web with a screen reader",
      description: "A short sample course for testing.",
      learningOutcome: "Read headings, lists and tables on a web page with a screen reader.",
      estimatedMinutes: 20, createdBy: admin.id,
    },
  });
  const mod = await db.module.create({ data: { courseId: course.id, title: "Getting started", position: 1024 } });
  const created = [];
  for (const [i, l] of lessons.entries()) {
    created.push(await db.lesson.create({ data: { moduleId: mod.id, title: l.title, position: (i + 1) * 1024, body: l.body as Prisma.InputJsonValue } }));
  }

  const report = evaluateCourse({
    learningOutcome: course.learningOutcome,
    lessons: created.map((l) => ({ id: l.id, title: l.title, moduleTitle: mod.title, body: l.body })),
  });
  if (report.blocking) throw new Error("The demo course does not pass its own publish gate: " + JSON.stringify(report));

  const now = new Date();
  for (const l of created) {
    await db.lesson.update({ where: { id: l.id }, data: { publishedBody: report.docs[l.id] as unknown as Prisma.InputJsonValue, publishedVersion: l.version, publishedAt: now } });
  }
  await db.course.update({ where: { id: course.id }, data: { state: "published", publishedAt: now, publishVersion: 1 } });

  const who = ["e2e-learner@example.test", ...(process.env.DEMO_ENROL_EMAIL ? [process.env.DEMO_ENROL_EMAIL.toLowerCase()] : [])];
  for (const email of who) {
    const u = await db.user.findUnique({ where: { email } });
    if (!u) { console.log(`(skipped ${email}: no such account)`); continue; }
    await db.enrollment.upsert({
      where: { userId_courseId: { userId: u.id, courseId: course.id } },
      create: { userId: u.id, courseId: course.id, enrolledBy: admin.id },
      update: {},
    });
  }
  console.log(`Demo course published and learners enrolled. Course id: ${course.id}`);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => db.$disconnect());