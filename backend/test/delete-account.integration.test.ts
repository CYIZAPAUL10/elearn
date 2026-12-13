import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "../src/lib/db";
import { createSession, validateSession } from "../src/modules/auth/session.service";
import { ERASED_NAME, eraseAccount } from "../src/modules/account/delete.service";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const RUN = process.env.AUTHZ_MATRIX === "1";
const stamp = Date.now();
const email = `erase-${stamp}@example.test`;

describe.skipIf(!RUN)("deleting an account", () => {
  let learnerId = "";
  let mixedId = "";
  let adminId = "";
  let orgId = "";
  let courseId = "";
  let certificateId = "";

  beforeAll(async () => {
    const admin = await db.user.findFirstOrThrow({ where: { email: "e2e-admin@example.test" } });
    adminId = admin.id;
    orgId = admin.organizationId!;
    const course = await db.course.findFirst({ where: { organizationId: orgId } });
    expect(course).not.toBeNull();
    courseId = course!.id;

    const learner = await db.user.create({
      data: {
        displayName: "Erase Me",
        email,
        username: `erase-${stamp}`,
        passwordHash: "$argon2id$placeholder",
        organizationId: orgId,
        roles: { create: [{ role: "learner" }] },
      },
    });
    learnerId = learner.id;

    const mixed = await db.user.create({
      data: {
        displayName: "Keep Me",
        email: `keep-${stamp}@example.test`,
        organizationId: orgId,
        roles: { create: [{ role: "learner" }, { role: "instructor" }] },
      },
    });
    mixedId = mixed.id;

    await db.displayPreference.create({ data: { userId: learnerId } });
    await db.userAtProfile.create({
      data: { userId: learnerId, selfReport: "v1.x.x.x.x", consentAt: new Date(), consentTextVersion: "t" },
    });
    await db.invitation.create({
      data: {
        organizationId: orgId,
        email: email.toUpperCase(),
        roles: ["learner"],
        tokenHash: `erase-token-${stamp}`,
        expiresAt: new Date(Date.now() + 86_400_000),
        createdBy: adminId,
      },
    });
    const enrollment = await db.enrollment.create({ data: { userId: learnerId, courseId, enrolledBy: adminId } });
    const cert = await db.certificate.create({
      data: {
        enrollmentId: enrollment.id,
        userId: learnerId,
        courseId,
        organizationId: orgId,
        code: `erase-code-${stamp}`,
        recipientName: "Erase Me",
        courseTitle: "Some course",
        organizationName: "Some organisation",
        issuedAt: new Date(),
      },
    });
    certificateId = cert.id;
  });

  afterAll(async () => {
    await db.invitation.deleteMany({ where: { tokenHash: `erase-token-${stamp}` } });
    await db.user.deleteMany({ where: { id: { in: [learnerId, mixedId].filter(Boolean) } } });
  });

  it("refuses someone who is not only a learner", async () => {
    expect(await eraseAccount(mixedId)).toBe("not_allowed");
    expect((await db.user.findUniqueOrThrow({ where: { id: mixedId } })).status).toBe("active");
  });

  it("reports a missing person", async () => {
    expect(await eraseAccount("00000000-0000-4000-8000-000000000000")).toBe("not_found");
  });

  it("erases the person but keeps their certificate and its name", async () => {
    const token = await createSession(learnerId, "erase-test");
    expect(await validateSession(token)).not.toBeNull();

    expect(await eraseAccount(learnerId)).toBe("deleted");

    const user = await db.user.findUniqueOrThrow({ where: { id: learnerId } });
    expect(user).toMatchObject({
      email: null,
      username: null,
      passwordHash: null,
      displayName: ERASED_NAME,
      status: "deleted",
    });
    expect(await validateSession(token)).toBeNull();
    expect(await db.session.count({ where: { userId: learnerId } })).toBe(0);
    expect(await db.displayPreference.count({ where: { userId: learnerId } })).toBe(0);
    expect(await db.userAtProfile.count({ where: { userId: learnerId } })).toBe(0);
    expect(await db.invitation.count({ where: { tokenHash: `erase-token-${stamp}` } })).toBe(0);
    expect((await db.enrollment.findFirstOrThrow({ where: { userId: learnerId } })).status).toBe("withdrawn");

    const cert = await db.certificate.findUniqueOrThrow({ where: { id: certificateId } });
    expect(cert.recipientName).toBe("Erase Me");
    expect(cert.code).toBe(`erase-code-${stamp}`);
  });

  it("cannot be done twice, and the email can be registered again", async () => {
    expect(await eraseAccount(learnerId)).toBe("not_allowed");
    const again = await db.user.create({ data: { displayName: "New Person", email } });
    await db.user.delete({ where: { id: again.id } });
  });
});