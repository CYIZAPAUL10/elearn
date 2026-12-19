import { describe, expect, it } from "vitest";
import {
  REMOVE_PHRASE,
  createMemberBody,
  detailsBody,
  passwordBody,
  removePhraseMatches,
} from "../src/modules/orgs/member-schemas";
const person = { displayName: "  Aline   Uwase ", email: "Aline@Example.TEST", password: "x".repeat(12), roles: ["learner"] };
describe("the body for adding a person", () => {
  it("tidies the name and the email address", () => {
    const r = createMemberBody.safeParse(person);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.displayName).toBe("Aline Uwase");
      expect(r.data.email).toBe("aline@example.test");
    }
  });
  it("needs an email address or a username", () => {
    const r = createMemberBody.safeParse({ ...person, email: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path[0] === "email")).toBe(true);
  });
  it("treats a blank email as missing when a username is given", () => {
    const r = createMemberBody.safeParse({ ...person, email: "  ", username: "Aline.U" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.email).toBeUndefined();
      expect(r.data.username).toBe("aline.u");
    }
  });
  it("refuses a bad username, a bad email, no roles, an unknown role and a name with control characters", () => {
    expect(createMemberBody.safeParse({ ...person, username: "no spaces!" }).success).toBe(false);
    expect(createMemberBody.safeParse({ ...person, email: "not-an-email" }).success).toBe(false);
    expect(createMemberBody.safeParse({ ...person, roles: [] }).success).toBe(false);
    expect(createMemberBody.safeParse({ ...person, roles: ["owner"] }).success).toBe(false);
    expect(createMemberBody.safeParse({ ...person, displayName: "Bad\u0007Name" }).success).toBe(false);
    expect(createMemberBody.safeParse({ ...person, displayName: "" }).success).toBe(false);
  });
});
describe("the body for changing details", () => {
  it("accepts one change, and null to remove an email or a username", () => {
    expect(detailsBody.safeParse({ displayName: "New Name" }).success).toBe(true);
    expect(detailsBody.safeParse({ email: null }).success).toBe(true);
    expect(detailsBody.safeParse({ username: "new.name" }).success).toBe(true);
  });
  it("refuses an empty change and an invalid value", () => {
    expect(detailsBody.safeParse({}).success).toBe(false);
    expect(detailsBody.safeParse({ email: "nope" }).success).toBe(false);
    expect(detailsBody.safeParse({ username: "a" }).success).toBe(false);
  });
});
describe("the password body and the removal phrase", () => {
  it("limits the password length", () => {
    expect(passwordBody.safeParse({ password: "x".repeat(129) }).success).toBe(false);
    expect(passwordBody.safeParse({ password: "x".repeat(12) }).success).toBe(true);
  });
  it("ignores capital letters and extra spaces in the phrase, and nothing else", () => {
    expect(removePhraseMatches(REMOVE_PHRASE)).toBe(true);
    expect(removePhraseMatches("  Delete   THIS person ")).toBe(true);
    expect(removePhraseMatches("delete person")).toBe(false);
    expect(removePhraseMatches(undefined)).toBe(false);
    expect(removePhraseMatches(42)).toBe(false);
  });
});