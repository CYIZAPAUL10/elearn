import { describe, expect, it } from "vitest";
import { summariseEnrolment } from "./enrol";

describe("summariseEnrolment", () => {
  it("says what happened, with the right singular and plural", () => {
    expect(summariseEnrolment({ enrolled: 1, reactivated: 0, alreadyEnrolled: 0, notMembers: 0 })).toBe("Enrolled 1 person.");
    expect(summariseEnrolment({ enrolled: 3, reactivated: 1, alreadyEnrolled: 2, notMembers: 0 })).toBe(
      "Enrolled 3 people. 1 person enrolled again, with their earlier progress. 2 people already enrolled.",
    );
  });
  it("explains people who could not be enrolled", () => {
    expect(summariseEnrolment({ enrolled: 0, reactivated: 0, alreadyEnrolled: 0, notMembers: 2 })).toBe(
      "2 people could not be enrolled because they are not members of your organisation.",
    );
  });
  it("never returns an empty message", () => {
    expect(summariseEnrolment({ enrolled: 0, reactivated: 0, alreadyEnrolled: 0, notMembers: 0 })).toBe("Nobody was enrolled.");
  });
});