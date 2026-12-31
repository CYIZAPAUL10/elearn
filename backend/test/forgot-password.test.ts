import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import { resetEmail } from "../src/modules/auth/reset.email";

const base = { displayName: "Lena <b>", webOrigin: "https://academy.example/", minutes: 60 };

describe("password reset email", () => {
  it("gives a link that carries the code, and the code itself", () => {
    const mail = resetEmail({ ...base, code: "AB2C-DE3F-GH4J" });
    const link = "https://academy.example/reset-password?code=AB2C-DE3F-GH4J";
    expect(mail.text).toContain(link);
    expect(mail.html).toContain(`href="${link}"`);
    expect(mail.text).toContain("enter: AB2C-DE3F-GH4J");
  });
  it("never puts a name into the page as HTML", () => {
    expect(resetEmail({ ...base, code: "AB2C-DE3F-GH4J" }).html).not.toContain("<b>");
    expect(resetEmail({ ...base, code: null }).html).not.toContain("<b>");
  });
  it("tells people who use Google how to sign in, without a code", () => {
    const mail = resetEmail({ ...base, code: null });
    expect(mail.text).toContain("Google");
    expect(mail.text).toContain("https://academy.example/login");
    expect(mail.text).not.toContain("reset-password");
  });
});

describe("forgot password route", () => {
  it("refuses an empty answer and another website", async () => {
    const app = buildApp({ logLevel: "silent" });
    const send = (origin: string, identifier: string) =>
      app.inject({
        method: "POST",
        url: "/api/auth/forgot-password",
        headers: { origin },
        payload: { identifier },
      });
    const empty = await send(env.WEB_ORIGIN, " ");
    expect(empty.statusCode).toBe(400);
    expect(empty.json().fields.identifier).toBeDefined();
    expect((await send("https://evil.example", "lena")).statusCode).toBe(403);
    await app.close();
  });
});
