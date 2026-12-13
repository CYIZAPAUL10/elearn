import { describe, expect, it } from "vitest";
import { accountStatusLabel, cleanRoles, roleList } from "./people";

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
});