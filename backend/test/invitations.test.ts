import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { hasAnyRole } from "../src/modules/auth/policy";
import { invitationEmail } from "../src/modules/orgs/invitation.email";

const user = (roles: ("learner" | "instructor" | "admin")[]) => ({
  id: "u1",
  organizationId: "o1",
  displayName: "T",
  roles,
});

describe("role policy", () => {
  it("grants access when any role matches (union of roles)", () => {
    expect(hasAnyRole(user(["learner", "admin"]), ["admin"])).toBe(true);
  });
  it("denies access when no role matches", () => {
    expect(hasAnyRole(user(["learner"]), ["admin"])).toBe(false);
  });
});

describe("invitation guards", () => {
  it("requires sign-in to create an invitation", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/orgs/current/invitations",
      headers: { origin: env.WEB_ORIGIN },
      payload: { email: "a@example.com", roles: ["learner"] },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("requires sign-in to list invitations", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/orgs/current/invitations",
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("refuses invitation creation from another origin", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/orgs/current/invitations",
      headers: { origin: "https://evil.example" },
      payload: { email: "a@example.com", roles: ["admin"] },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("answers 404 with the generic message for a malformed token, without touching the database", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/invitations/short-token",
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBe("invitation_invalid");
    await app.close();
  });

  it("rejects an over-long token before it reaches our handler", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "GET",
      url: `/api/invitations/${"x".repeat(200)}`,
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(res.statusCode).toBeLessThan(500);
    await app.close();
  });
});

describe("invitation email", () => {
  const mail = invitationEmail({
    organizationName: "Inclusion <b>Rwanda</b>",
    link: "http://localhost:3000/invite/abc",
    roles: ["learner"],
    days: 14,
  });

  it("has the link in both the plain-text and HTML parts", () => {
    expect(mail.text).toContain("http://localhost:3000/invite/abc");
    expect(mail.html).toContain('href="http://localhost:3000/invite/abc"');
  });

  it("escapes the organisation name in HTML", () => {
    expect(mail.html).not.toContain("<b>Rwanda</b>");
    expect(mail.html).toContain("&lt;b&gt;Rwanda&lt;/b&gt;");
  });
});