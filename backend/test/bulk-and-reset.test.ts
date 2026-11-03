import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app";
import { env } from "../src/config/env";
import {
  MAX_IMPORT_ROWS,
  buildErrorReport,
  csvCell,
  parseCsv,
  parseInviteCsv,
} from "../src/modules/orgs/csv";
import { newResetCode, normalizeResetCode } from "../src/modules/auth/reset-code";

describe("CSV parsing", () => {
  it("handles quoted commas and doubled quotes", () => {
    expect(parseCsv('a,"b,c","d ""e"""\n1,2,3')).toEqual([
      ["a", "b,c", 'd "e"'],
      ["1", "2", "3"],
    ]);
  });
  it("handles CRLF, a byte order mark and a trailing newline", () => {
    expect(parseCsv("\uFEFFemail,role\r\na@x.org,learner\r\n")).toEqual([
      ["email", "role"],
      ["a@x.org", "learner"],
    ]);
  });
  it("reads a semicolon separated file", () => {
    const r = parseInviteCsv("email;role\na@x.org;instructor");
    expect(r).toEqual({ rows: [{ row: 1, email: "a@x.org", role: "instructor" }] });
  });
  it("works without a role column", () => {
    const r = parseInviteCsv("Email\na@x.org");
    expect(r).toEqual({ rows: [{ row: 1, email: "a@x.org", role: "" }] });
  });
  it("rejects a file without an email column", () => {
    expect(parseInviteCsv("name,role\nA,learner")).toHaveProperty("error");
  });
  it("rejects an empty file and a header-only file", () => {
    expect(parseInviteCsv("")).toHaveProperty("error");
    expect(parseInviteCsv("email,role\n")).toHaveProperty("error");
  });
  it("accepts exactly the maximum number of rows and rejects one more", () => {
    const make = (n: number) =>
      ["email,role", ...Array.from({ length: n }, (_, i) => `u${i}@x.org,learner`)].join("\n");
    expect(parseInviteCsv(make(MAX_IMPORT_ROWS))).toHaveProperty("rows");
    expect(parseInviteCsv(make(MAX_IMPORT_ROWS + 1))).toHaveProperty("error");
  });
});

describe("CSV output safety", () => {
  it("neutralises formula starters", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@sum")).toBe("'@sum");
  });
  it("leaves normal text alone and quotes special characters", () => {
    expect(csvCell("hello")).toBe("hello");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
  });
  it("builds a report with a header and neutralised values", () => {
    const report = buildErrorReport([{ row: 3, email: "=1+1", reason: "The email address is not valid." }]);
    expect(report).toContain("Row,Email,Reason");
    expect(report).toContain("3,'=1+1,The email address is not valid.");
  });
});

describe("reset codes", () => {
  it("generates codes shaped XXXX-XXXX-XXXX from the safe alphabet", () => {
    for (let i = 0; i < 50; i++) {
      expect(newResetCode().display).toMatch(
        /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/,
      );
    }
  });
  it("normalises case, spaces and dashes", () => {
    const { raw, display } = newResetCode();
    expect(normalizeResetCode(display.toLowerCase())).toBe(raw);
    expect(normalizeResetCode(display.replace(/-/g, " "))).toBe(raw);
  });
  it("rejects codes of the wrong length", () => {
    expect(normalizeResetCode("ABCD-EFGH")).toBeNull();
  });
});

describe("guards", () => {
  const origin = { origin: env.WEB_ORIGIN };

  it("requires sign-in for every admin route", async () => {
    const app = buildApp();
    const uuid = "11111111-1111-4111-8111-111111111111";
    const calls = [
      { method: "GET", url: "/api/orgs/current/members" },
      { method: "POST", url: `/api/orgs/current/members/${uuid}/reset-code`, headers: origin },
      { method: "POST", url: "/api/orgs/current/bulk-imports", headers: origin, payload: { csv: "email\na@x.org" } },
      { method: "GET", url: "/api/orgs/current/bulk-imports" },
      { method: "GET", url: `/api/orgs/current/bulk-imports/${uuid}/errors.csv` },
    ] as const;
    for (const c of calls) {
      const res = await app.inject({ ...c });
      expect(res.statusCode, `${c.method} ${c.url}`).toBe(401);
    }
    await app.close();
  });

  it("refuses password reset from another origin", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      headers: { origin: "https://evil.example" },
      payload: { identifier: "a", code: "b", password: "c" },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("rejects a short new password before touching the database", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      headers: origin,
      payload: { identifier: "lena", code: "AAAA-BBBB-CCCC", password: "short" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().fields.password).toBeDefined();
    await app.close();
  });
});