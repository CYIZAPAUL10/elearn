import { describe, it, expect } from "vitest";
import { describeWait, throttleKey } from "../src/modules/auth/throttle.service";

describe("login throttle helpers", () => {
  it("uses the same key whatever the case or spacing", () => {
    expect(throttleKey(" Learner@Example.com ")).toBe(throttleKey("learner@example.com"));
  });
  it("keys differ per identifier and never contain the identifier", () => {
    expect(throttleKey("a@example.com")).not.toBe(throttleKey("b@example.com"));
    expect(throttleKey("a@example.com")).not.toContain("example");
    expect(throttleKey("a@example.com")).toHaveLength(64);
  });
  it("describes waits in whole minutes", () => {
    expect(describeWait(1)).toBe("1 minute");
    expect(describeWait(60)).toBe("1 minute");
    expect(describeWait(61)).toBe("2 minutes");
    expect(describeWait(900)).toBe("15 minutes");
  });
});