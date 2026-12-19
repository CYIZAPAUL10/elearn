import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { csrfTokenFor } from "../src/lib/csrf";
import { db } from "../src/lib/db";
import { hashPassword, verifyPassword } from "../src/modules/auth/password";
import { hashToken } from "../src/modules/auth/session.service";
import { createSession, validateSession } from "../src/modules/auth/session.service";
import type { Actor } from "../src/modules/orgs/member-admin.service";
import {
  FORMER_NAME,
  createMember,
  removeMember,
  setMemberPassword,
  updateMemberDetails,
} from "../src/modules/orgs/member-crud.service";
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
const RUN = process.env.AUTHZ_MATRIX === "1";
const stamp = Date.now();
const AGENT = "crud-test";
const TEMP = "Temporary-pass-1";
const NEW_PASSWORD = `A-brand-new-pass-${stamp}`;
describe.skipIf(!RUN)("adding, editing and removing people", () => {
  let admin: Actor;
  let instructor: Actor;
  let outsiderId = "";
  let orgId = "";
  let courseId = "";
  let lessonId = "";
  const created: string[] = [];
  const make = async (tag: string) => {
    const r = await createMember(admin, {
      displayName: `Crud ${tag}`,
      email: `crud-${tag}-${stamp}@example.test`,
      passwordHash: await hashPassword(TEMP),
      roles: ["learner"],
    });
    if (!r.ok) throw new Error(`could not create ${tag}: ${r.reason}`);
    created.push(r.member.id);
    return r.member;
  };
  beforeAll(async () => {
    const a = await db.user.findFirstOrThrow({ where: { email: "e2e-admin@example.test" } });
    const i = await db.user.findFirstOrThrow({ where: { email: "e2e-instructor@example.test" } });
    const o = await db.user.findFirstOrThrow({ where: { email: "e2e-newcomer@example.test" } });
    orgId = a.organizationId!;
    admin = { id: a.id, organizationId: orgId };
    instructor = { id: i.id, organizationId: orgId };
    outsiderId = o.id;
    const course = await db.course.findFirstOrThrow({ where: { organizationId: orgId } });
    courseId = course.id;
    lessonId = (await db.lesson.findFirstOrThrow({ where: { module: { courseId } } })).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: created } } });
  });
  it("adds a person who must replace the temporary password", async () => {
    const m = await make("add");
    const row = await db.user.findUniqueOrThrow({ where: { id: m.id }, include: { roles: true, identities: true } });
    expect(row.organizationId).toBe(orgId);
    expect(row.mustChangePassword).toBe(true);
    expect(row.passwordHash).toMatch(/^\$argon2/);
    expect(row.passwordHash).not.toContain(TEMP);
    expect(await verifyPassword(row.passwordHash!, TEMP)).toBe(true);
    expect(row.roles.map((r) => r.role)).toEqual(["learner"]);
    expect(row.identities.map((x) => x.provider)).toEqual(["password"]);
  });
  it("refuses an email address or a username that is already used", async () => {
    const m = await make("dup");
    const sameEmail = await createMember(admin, {
      displayName: "Copy",
      email: m.email!,
      passwordHash: await hashPassword(TEMP),
      roles: ["learner"],
    });
    expect(sameEmail).toMatchObject({ ok: false, reason: "conflict", field: "email" });
    const withName = await createMember(admin, {
      displayName: "Named",
      username: `crud-user-${stamp}`,
      passwordHash: await hashPassword(TEMP),
      roles: ["learner"],
    });
    if (!withName.ok) throw new Error("setup failed");
    created.push(withName.member.id);
    const sameUsername = await createMember(admin, {
      displayName: "Copy",
      username: `crud-user-${stamp}`,
      passwordHash: await hashPassword(TEMP),
      roles: ["learner"],
    });
    expect(sameUsername).toMatchObject({ ok: false, reason: "conflict", field: "username" });
  });
  it("refuses anyone who is not an admin", async () => {
    expect(
      await createMember(instructor, {
        displayName: "Nope",
        email: `nope-${stamp}@example.test`,
        passwordHash: await hashPassword(TEMP),
        roles: ["learner"],
      }),
    ).toMatchObject({ ok: false, reason: "forbidden" });
  });
  it("changes the sign-in details and ends the person's sessions", async () => {
    const m = await make("edit");
    const token = await createSession(m.id, AGENT);
    expect(await validateSession(token)).not.toBeNull();
    const email = `crud-edit-new-${stamp}@example.test`;
    const r = await updateMemberDetails(admin, m.id, { email, displayName: "Crud Edited" });
    expect(r).toMatchObject({ ok: true, changed: true, signInChanged: true, nameChanged: true });
    const row = await db.user.findUniqueOrThrow({ where: { id: m.id }, include: { identities: true } });
    expect(row.email).toBe(email);
    expect(row.emailVerifiedAt).toBeNull();
    expect(row.displayName).toBe("Crud Edited");
    expect(row.identities[0]!.providerSubject).toBe(email);
    expect(await validateSession(token)).toBeNull();
  });
  it("keeps the session when nothing about sign-in changes, and reports no change", async () => {
    const m = await make("same");
    const token = await createSession(m.id, AGENT);
    const r = await updateMemberDetails(admin, m.id, { displayName: m.displayName });
    expect(r).toMatchObject({ ok: true, changed: false, signInChanged: false });
    expect(await validateSession(token)).not.toBeNull();
  });
  it("will not remove a person's only way to sign in", async () => {
    const m = await make("only");
    expect(await updateMemberDetails(admin, m.id, { email: null })).toMatchObject({ ok: false, reason: "no_sign_in" });
    expect((await db.user.findUniqueOrThrow({ where: { id: m.id } })).email).toBe(m.email);
  });
  it("refuses an email address someone else uses", async () => {
    const a = await make("c1");
    const b = await make("c2");
    expect(await updateMemberDetails(admin, b.id, { email: a.email })).toMatchObject({
      ok: false,
      reason: "conflict",
      field: "email",
    });
  });
  it("sets a password: sessions end, the person must change it, old reset codes stop", async () => {
    const m = await make("pw");
    await db.user.update({ where: { id: m.id }, data: { mustChangePassword: false } });
    const token = await createSession(m.id, AGENT);
    await db.passwordResetCode.create({
      data: {
        userId: m.id,
        codeHash: `crud-code-${stamp}`,
        expiresAt: new Date(Date.now() + 3_600_000),
        createdBy: admin.id,
      },
    });
    const hash = await hashPassword("Another-temp-pass-2");
    expect(await setMemberPassword(admin, m.id, hash)).toEqual({ ok: true });
    const row = await db.user.findUniqueOrThrow({ where: { id: m.id } });
    expect(row.mustChangePassword).toBe(true);
    expect(await verifyPassword(row.passwordHash!, "Another-temp-pass-2")).toBe(true);
    expect(await validateSession(token)).toBeNull();
    const open = await db.passwordResetCode.count({ where: { userId: m.id, usedAt: null } });
    expect(open).toBe(0);
  });
  it("will not let an admin act on their own account or on someone outside the organisation", async () => {
    expect(await updateMemberDetails(admin, admin.id, { displayName: "Me" })).toMatchObject({ reason: "self" });
    expect(await setMemberPassword(admin, admin.id, "x")).toMatchObject({ reason: "self" });
    expect(await removeMember(admin, admin.id)).toMatchObject({ reason: "self" });
    expect(await updateMemberDetails(admin, outsiderId, { displayName: "X" })).toMatchObject({ reason: "not_found" });
    expect(await setMemberPassword(admin, outsiderId, "x")).toMatchObject({ reason: "not_found" });
    expect(await removeMember(admin, outsiderId)).toMatchObject({ reason: "not_found" });
  });
  it("removes a person but keeps their progress, enrolment and certificate", async () => {
    const m = await make("gone");
    const token = await createSession(m.id, AGENT);
    await db.displayPreference.create({ data: { userId: m.id } });
    await db.userAtProfile.create({
      data: { userId: m.id, selfReport: "v1.x.x.x.x", consentAt: new Date(), consentTextVersion: "t" },
    });
    await db.invitation.create({
      data: {
        organizationId: orgId,
        email: m.email!.toUpperCase(),
        roles: ["learner"],
        tokenHash: `crud-invite-${stamp}`,
        expiresAt: new Date(Date.now() + 86_400_000),
        createdBy: admin.id,
      },
    });
    const enrollment = await db.enrollment.create({ data: { userId: m.id, courseId, enrolledBy: admin.id } });
    await db.lessonProgress.create({ data: { userId: m.id, lessonId, status: "complete", completedAt: new Date() } });
    const cert = await db.certificate.create({
      data: {
        enrollmentId: enrollment.id,
        userId: m.id,
        courseId,
        organizationId: orgId,
        code: `crud-code-${stamp}`,
        recipientName: m.displayName,
        courseTitle: "Some course",
        organizationName: "Some organisation",
        issuedAt: new Date(),
      },
    });
    expect(await removeMember(admin, m.id)).toEqual({ ok: true });
    const row = await db.user.findUniqueOrThrow({ where: { id: m.id } });
    expect(row).toMatchObject({
      email: null,
      username: null,
      passwordHash: null,
      displayName: FORMER_NAME,
      status: "deleted",
      mustChangePassword: false,
      organizationId: orgId,
    });
    expect(await db.userRole.count({ where: { userId: m.id } })).toBe(0);
    expect(await db.authIdentity.count({ where: { userId: m.id } })).toBe(0);
    expect(await db.session.count({ where: { userId: m.id } })).toBe(0);
    expect(await db.displayPreference.count({ where: { userId: m.id } })).toBe(0);
    expect(await db.userAtProfile.count({ where: { userId: m.id } })).toBe(0);
    expect(await db.invitation.count({ where: { tokenHash: `crud-invite-${stamp}` } })).toBe(0);
    expect(await validateSession(token)).toBeNull();
    expect(await db.lessonProgress.count({ where: { userId: m.id } })).toBe(1);
    expect((await db.enrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status).toBe("active");
    const kept = await db.certificate.findUniqueOrThrow({ where: { id: cert.id } });
    expect(kept.recipientName).toBe(m.displayName);
    // Gone for good: it cannot be edited or removed again, and the email address is free.
    expect(await removeMember(admin, m.id)).toMatchObject({ reason: "not_found" });
    expect(await updateMemberDetails(admin, m.id, { displayName: "Back" })).toMatchObject({ reason: "not_found" });
    const again = await db.user.create({ data: { displayName: "Reused", email: m.email } });
    await db.user.delete({ where: { id: again.id } });
  });
  it("lets a person with a temporary password do nothing except change it", async () => {
    const m = await make("http");
    const token = await createSession(m.id, AGENT);
    const other = await createSession(m.id, AGENT);
    const app = buildApp();
    try {
      const cookies = { sid: token };
      const me = await app.inject({ method: "GET", url: "/api/auth/me", cookies });
      expect(me.statusCode).toBe(200);
      expect(me.json().user.mustChangePassword).toBe(true);
      const blocked = await app.inject({ method: "GET", url: "/api/orgs/current/members", cookies });
      expect(blocked.statusCode).toBe(403);
      expect(blocked.json().error).toBe("password_change_required");
      const headers = { origin: env.WEB_ORIGIN, "x-csrf-token": csrfTokenFor(token) };
      const wrong = await app.inject({
        method: "POST",
        url: "/api/me/password",
        cookies,
        headers,
        payload: { currentPassword: "Not-the-password-1", newPassword: NEW_PASSWORD },
      });
      expect(wrong.statusCode).toBe(403);
      const same = await app.inject({
        method: "POST",
        url: "/api/me/password",
        cookies,
        headers,
        payload: { currentPassword: TEMP, newPassword: TEMP },
      });
      expect(same.statusCode).toBe(400);
      const ok = await app.inject({
        method: "POST",
        url: "/api/me/password",
        cookies,
        headers,
        payload: { currentPassword: TEMP, newPassword: NEW_PASSWORD },
      });
      expect(ok.statusCode).toBe(200);
      const row = await db.user.findUniqueOrThrow({ where: { id: m.id } });
      expect(row.mustChangePassword).toBe(false);
      expect(await verifyPassword(row.passwordHash!, NEW_PASSWORD)).toBe(true);
      expect(await validateSession(token)).not.toBeNull();
      expect(await validateSession(other)).toBeNull();
      expect(
        await db.session.count({ where: { tokenHash: hashToken(token), revokedAt: null } }),
      ).toBe(1);
      // No longer restricted. A learner is simply not allowed to list people.
      const after = await app.inject({ method: "GET", url: "/api/orgs/current/members", cookies });
      expect(after.statusCode).toBe(403);
      expect(after.json().error).toBe("forbidden");
    } finally {
      await app.close();
    }
  });
});