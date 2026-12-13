import "dotenv/config";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import type { Prisma } from "@prisma/client";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession, revokeSession } from "../src/modules/auth/session.service";

const PREFIX = "LOADTEST";
const LEARNERS = Number(process.env.LOAD_LEARNERS ?? 500);
const SECONDS = Number(process.env.LOAD_SECONDS ?? 60);
const MIN_P95_LIMIT_MS = 800;

type Learner = { id: string; token: string; ip: string };
type Sample = { ms: number; status: number };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const between = (a: number, b: number) => a + Math.random() * (b - a);

function percentile(values: number[], p: number) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((x, y) => x - y);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

async function wipe() {
  const users = await db.user.findMany({ where: { email: { startsWith: "loadtest-" } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const courses = await db.course.findMany({ where: { title: { startsWith: PREFIX } }, select: { id: true } });
  const courseIds = courses.map((c) => c.id);
  if (courseIds.length > 0) {
    await db.certificate.deleteMany({ where: { courseId: { in: courseIds } } });
    await db.course.deleteMany({ where: { id: { in: courseIds } } });
  }
  await db.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const lessonDoc = (n: number) =>
  ({
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: `Lesson ${n}` }] },
      ...Array.from({ length: 12 }, (_, k) =>
        para(`Paragraph ${k + 1} of lesson ${n}. ${"Learning takes practice and patience. ".repeat(8)}`),
      ),
    ],
  }) as unknown as Prisma.InputJsonValue;

async function main() {
  if (env.NODE_ENV === "production") throw new Error("Refusing to run when NODE_ENV is production.");
  if (process.env.ALLOW_LOAD_TEST !== "1") {
    throw new Error("Set ALLOW_LOAD_TEST=1 to confirm this is a development database.");
  }
  const admin = await db.user.findUnique({ where: { email: "e2e-admin@example.test" } });
  if (!admin?.organizationId) throw new Error("Run: npm run seed:e2e");
  const orgId = admin.organizationId;

  console.log("Cleaning leftovers from earlier runs...");
  await wipe();

  console.log(`Creating a test course and ${LEARNERS} learners...`);
  const now = new Date();
  const course = await db.course.create({
    data: {
      organizationId: orgId, title: `${PREFIX} course`, learningOutcome: "Load test outcome",
      createdBy: admin.id, state: "published", publishedAt: now,
    },
  });
  const lessonModule = await db.module.create({ data: { courseId: course.id, title: "Lessons", position: 1 } });
  const lessonIds: string[] = [];
  for (let n = 1; n <= 3; n++) {
    const doc = lessonDoc(n);
    const l = await db.lesson.create({
      data: {
        moduleId: lessonModule.id, title: `Lesson ${n}`, position: n, body: doc,
        publishedBody: doc, publishedVersion: 1, publishedAt: now,
      },
    });
    lessonIds.push(l.id);
  }
  // A required quiz nobody passes keeps the course unfinished: no certificates, no jobs.
  const quizModule = await db.module.create({ data: { courseId: course.id, title: "Quiz", position: 2 } });
  await db.quiz.create({
    data: {
      moduleId: quizModule.id, title: `${PREFIX} quiz`, required: true, passMark: 70, publishedAt: now,
      questions: {
        create: [{ position: 0, type: "truefalse", prompt: "This is a test.", points: 1, config: { answer: true }, explanation: "" }],
      },
    },
  });

  const rows = Array.from({ length: LEARNERS }, (_, i) => ({ id: randomUUID(), i }));
  await db.user.createMany({
    data: rows.map((r) => ({
      id: r.id, displayName: `${PREFIX} ${r.i}`, email: `loadtest-${r.i}@example.test`,
      organizationId: orgId, status: "active",
    })),
  });
  await db.userRole.createMany({ data: rows.map((r) => ({ userId: r.id, role: "learner" as const })) });
  await db.enrollment.createMany({
    data: rows.map((r) => ({ userId: r.id, courseId: course.id, enrolledBy: admin.id })),
  });
  const learners: Learner[] = [];
  await inBatches(rows, 25, async (r) => {
    learners.push({ id: r.id, token: await createSession(r.id), ip: `10.${(r.i >> 8) & 255}.${r.i & 255}.7` });
  });

  const app = buildApp({ logLevel: "silent" });
  await app.ready();
  const base = await app.listen({ port: 0, host: "127.0.0.1" });

  const rand = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
  const actions = [
    { name: "dashboard", weight: 25, method: "GET", path: () => "/api/me/courses" },
    { name: "course", weight: 25, method: "GET", path: () => `/api/me/courses/${course.id}` },
    { name: "lesson", weight: 30, method: "GET", path: () => `/api/me/courses/${course.id}/lessons/${rand(lessonIds)}` },
    { name: "complete", weight: 10, method: "POST", path: () => `/api/me/courses/${course.id}/lessons/${rand(lessonIds)}/complete` },
    { name: "preferences", weight: 5, method: "GET", path: () => "/api/me/preferences" },
    { name: "quiz", weight: 5, method: "GET", path: () => `/api/me/courses/${course.id}/modules/${quizModule.id}/quiz` },
  ];
  const pick = () => {
    let r = Math.random() * 100;
    for (const a of actions) if ((r -= a.weight) < 0) return a;
    return actions[0];
  };

  async function call(l: Learner, method: string, path: string) {
    const headers: Record<string, string> = { cookie: `sid=${l.token}`, "x-forwarded-for": l.ip };
    let body: string | undefined;
    if (method === "POST") {
      headers.origin = env.WEB_ORIGIN;
      headers["x-csrf-token"] = csrfTokenFor(l.token);
      headers["content-type"] = "application/json";
      body = "{}";
    }
    const t0 = performance.now();
    try {
      const res = await fetch(base + path, { method, headers, body });
      const text = await res.text();
      return { status: res.status, ms: performance.now() - t0, text };
    } catch (err) {
      return { status: 0, ms: performance.now() - t0, text: String(err) };
    }
  }

  try {
    console.log("Checking every call once with one learner...");
    for (const a of actions) {
      const r = await call(learners[0], a.method, a.path());
      if (r.status < 200 || r.status >= 300) {
        throw new Error(`Preflight failed: ${a.name} returned ${r.status}: ${r.text.slice(0, 300)}`);
      }
    }

      console.log("Measuring the database round-trip time...");
    const pings: number[] = [];
    for (let k = 0; k < 15; k++) {
      const t0 = performance.now();
      await db.$queryRaw`SELECT 1`;
      pings.push(performance.now() - t0);
    }
    const rtt = Math.max(1, percentile(pings, 50));
    console.log(`Database round trip: ${rtt.toFixed(0)} ms (from a Frankfurt host this is about 2 ms).`);
    type QueryEvent = { query: string; duration: number };
    let recording: QueryEvent[] | null = null;
    const counting = process.env.QUERY_LOG === "1";
    if (counting) {
      (db as unknown as { $on(e: "query", cb: (ev: QueryEvent) => void): void }).$on("query", (ev) =>
        recording?.push(ev),
      );
    }
    console.log("Measuring one learner on their own (baseline, after a warm-up)...");
    const base95: number[] = [];
    const perAction: Record<string, { p50_ms: number; roundTrips: number; queries: number; dbMs: number }> = {};
    for (const a of actions) {
      await call(learners[0], a.method, a.path());
      await call(learners[0], a.method, a.path());
      const times: number[] = [];
      for (let k = 0; k < 10; k++) times.push((await call(learners[0], a.method, a.path())).ms);
      base95.push(...times);
      const p50 = percentile(times, 50);
      let queries = 0;
      let dbMs = 0;
      if (counting) {
        recording = [];
        await call(learners[0], a.method, a.path());
        const seen: QueryEvent[] = recording;
        recording = null;
        queries = seen.length;
        dbMs = Math.round(seen.reduce((sum, q) => sum + q.duration, 0));
        if (process.env.LOAD_SHOW_SQL === "1") {
          console.log(`--- ${a.name}`);
          for (const q of seen) {
            console.log(`${String(Math.round(q.duration)).padStart(5)} ms  ${q.query.replace(/\s+/g, " ").slice(0, 110)}`);
          }
        }
      }
      perAction[a.name] = { p50_ms: Math.round(p50), roundTrips: Math.round(p50 / rtt), queries, dbMs };
    }
    console.table(perAction);
    const baselineP95 = percentile(base95, 95);
    const limit = Math.max(MIN_P95_LIMIT_MS, 3 * baselineP95);
    console.log(`Baseline p95 ${baselineP95.toFixed(0)} ms. Pass limit under load: p95 <= ${limit.toFixed(0)} ms.\n`);
    let allPassed = true;
    const phases = [
      { label: "Normal day (about 100 requests per second)", think: [3000, 7000] },
      { label: "Stress (about 200 requests per second)", think: [1500, 3500] },
    ];
    const scale = LEARNERS / 500;
    for (const phase of phases) {
      const samples = new Map<string, Sample[]>();
      const stopAt = Date.now() + SECONDS * 1000;
      const started = performance.now();
      await Promise.all(
        learners.map(async (l) => {
          await sleep(Math.random() * Math.min(10_000, SECONDS * 300));
          while (Date.now() < stopAt) {
            const a = pick();
            const r = await call(l, a.method, a.path());
            const list = samples.get(a.name) ?? [];
            list.push({ ms: r.ms, status: r.status });
            samples.set(a.name, list);
            await sleep(between(phase.think[0], phase.think[1]));
          }
        }),
      );
      const seconds = (performance.now() - started) / 1000;
      const all = [...samples.values()].flat();
      const serverErrors = all.filter((s) => s.status >= 500 || s.status === 0).length;
      const failed = all.filter((s) => s.status < 200 || s.status >= 300).length;
      const p95 = percentile(all.map((s) => s.ms), 95);
      console.log(`=== ${phase.label}, ${LEARNERS} learners, ${SECONDS}s ===`);
      console.table(
        Object.fromEntries(
          [...samples.entries()].map(([name, list]) => [
            name,
            {
              requests: list.length,
              failed: list.filter((s) => s.status < 200 || s.status >= 300).length,
              p50: Math.round(percentile(list.map((s) => s.ms), 50)),
              p95: Math.round(percentile(list.map((s) => s.ms), 95)),
              p99: Math.round(percentile(list.map((s) => s.ms), 99)),
              max: Math.round(Math.max(...list.map((s) => s.ms))),
            },
          ]),
        ),
      );
      const passed = serverErrors === 0 && failed === 0 && p95 <= limit;
      allPassed &&= passed;
      console.log(
        `${all.length} requests, ${(all.length / seconds).toFixed(0)}/s (expected about ${Math.round((phase.label.includes("Stress") ? 200 : 100) * scale)}/s), ` +
          `failed ${failed}, server errors ${serverErrors}, overall p95 ${p95.toFixed(0)} ms -> ${passed ? "PASS" : "FAIL"}\n`,
      );
    }
    console.log(allPassed ? "ALL PHASES PASSED" : "SOME PHASES FAILED");
    process.exitCode = allPassed ? 0 : 1;
  } finally {
    await app.close();
    await inBatches(learners, 25, (l) => revokeSession(l.token));
    console.log("Cleaning up test data...");
    await wipe();
  }
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());