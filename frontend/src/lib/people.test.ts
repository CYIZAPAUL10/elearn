import { describe, expect, it } from "vitest";
import { accountStatusLabel, cleanRoles, filterPeople, roleList } from "./people";

describe("people helpers", () => {
  it("keeps valid roles once each, in a fixed order", () => {
    expect(cleanRoles(["admin", "bogus", "learner", "admin"])).toEqual(["learner", "admin"]);
    expect(cleanRoles([])).toEqual([]);
    expect(cleanRoles(["superuser"])).toEqual([]);
  });
  it("writes a role list in words", () => {
    expect(roleList(["admin", "learner"])).toBe("Learner, Admin");
    expect(roleList([])).toBe("No roles");
  });
  it("labels the account status", () => {
    expect(accountStatusLabel("active")).toBe("Active");
    expect(accountStatusLabel("disabled")).toBe("Disabled");
  });
});describe("filterPeople", () => {
  const people = [
    { displayName: "Alice Uwase", email: "alice@example.test", username: null },
    { displayName: "Bob Habimana", email: null, username: "bob.h" },
  ];
  it("returns everybody for an empty search", () => {
    expect(filterPeople(people, "  ")).toHaveLength(2);
  });
  it("matches name, email and username without caring about capitals", () => {
    expect(filterPeople(people, "ALICE")).toHaveLength(1);
    expect(filterPeople(people, "example.test")).toHaveLength(1);
    expect(filterPeople(people, "bob.h")).toHaveLength(1);
    expect(filterPeople(people, "nobody")).toHaveLength(0);
  });
});