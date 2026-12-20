import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { createSession } from "../src/modules/auth/session.service";
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
const RUN = process.env.AUTHZ_MATRIX === "1";
describe.skipIf(!RUN)("the certificate design of a course", () => {
  let courseId = "";
  let token = "";
  let before: { certificateEnabled: boolean; certificateDesign: Prisma.JsonValue | null };
  const app = buildApp();
  const call = (method: "GET" | "PUT", url: string, payload?: unknown) =>
    app.inject({
      method,
      url: `/api/courses/${courseId}/certificate${url}`,
      cookies: { sid: token },
      headers: { origin: env.WEB_ORIGIN, "x-csrf-token": csrfTokenFor(token) },
      payload: payload as object | undefined,
    });
  beforeAll(async () => {
    const admin = await db.user.findFirstOrThrow({ where: { email: "e2e-admin@example.test" } });
    const course = await db.course.findFirstOrThrow({ where: { organizationId: admin.organizationId! } });
    courseId = course.id;
    before = { certificateEnabled: course.certificateEnabled, certificateDesign: course.certificateDesign };
    token = await createSession(admin.id, "design-test");
  });
  afterAll(async () => {
    await db.course.update({
      where: { id: courseId },
      data: {
        certificateEnabled: before.certificateEnabled,
        certificateDesign: before.certificateDesign === null ? Prisma.DbNull : (before.certificateDesign as Prisma.InputJsonValue),
      },
    });
    await db.session.deleteMany({ where: { userAgent: "design-test" } });
    await app.close();
  });
  it("reads the design, with defaults when none was saved", async () => {
    const r = await call("GET", "");
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ enabled: expect.any(Boolean), design: { layout: expect.any(String) } });
  });
  it("saves a design and reads it back", async () => {
    const put = await call("PUT", "/design", {
      layout: "left",
      accent: "teal",
      title: "Well done",
      signers: [{ name: "A. Person", title: "Director" }],
    });
    expect(put.statusCode).toBe(200);
    const got = (await call("GET", "")).json();
    expect(got.custom).toBe(true);
    expect(got.design).toMatchObject({ layout: "left", accent: "teal", title: "Well done" });
    expect(got.design.signers[0]).toMatchObject({ name: "A. Person", title: "Director" });
  });
  it("refuses a design with a problem, in plain words", async () => {
    const r = await call("PUT", "/design", { accent: "pink" });
    expect(r.statusCode).toBe(400);
    expect(r.json().problems.length).toBeGreaterThan(0);
  });
  it("refuses a picture that is not one of this course's ready images", async () => {
    const r = await call("PUT", "/design", {
      backgroundAssetId: "99999999-9999-4999-8999-999999999999",
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().problems[0]).toMatch(/not available/);
  });
  it("switches certificates off and on", async () => {
    expect((await call("PUT", "/enabled", { enabled: false })).json().enabled).toBe(false);
    expect((await call("GET", "")).json().enabled).toBe(false);
    expect((await call("PUT", "/enabled", { enabled: true })).json().enabled).toBe(true);
    expect((await call("PUT", "/enabled", { enabled: "yes" })).statusCode).toBe(400);
  });
  it("makes a preview PDF of the saved design", async () => {
    const r = await call("GET", "/preview.pdf");
    expect(r.statusCode).toBe(200);
    expect(r.headers["content-type"]).toBe("application/pdf");
    expect(r.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");
  });
});