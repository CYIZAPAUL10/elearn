import { describe, expect, it } from "vitest";
import { redactUrl, serializeRequest } from "../src/lib/log-redact";

describe("log redaction", () => {
  it("hides invitation tokens, keeping the rest of the path", () => {
    expect(redactUrl("/api/invitations/abc123")).toBe("/api/invitations/[redacted]");
    expect(redactUrl("/api/invitations/abc123/accept")).toBe("/api/invitations/[redacted]/accept");
  });
  it("hides certificate verification codes", () => {
    expect(redactUrl("/api/verify/XYZ-999")).toBe("/api/verify/[redacted]");
  });
  it("hides every query string", () => {
    expect(redactUrl("/api/auth/google/callback?code=1&state=2")).toBe(
      "/api/auth/google/callback?[redacted]",
    );
  });
  it("leaves ordinary paths alone", () => {
    expect(redactUrl("/api/me/courses")).toBe("/api/me/courses");
  });
  it("logs the request shape without the secret", () => {
    const shape = serializeRequest({
      method: "POST",
      url: "/api/invitations/SECRET/accept",
      host: "x",
      ip: "1.2.3.4",
    });
    expect(JSON.stringify(shape)).not.toContain("SECRET");
    expect(shape.remoteAddress).toBe("1.2.3.4");
  });
});