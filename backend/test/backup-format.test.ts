import { describe, expect, it } from "vitest";
import { backupName, oldCopies, parentsFirst, quoted } from "../src/lib/backup-format";

describe("daily copy", () => {
  it("names a copy after its date and time", () => {
    expect(backupName(new Date("2027-01-02T03:04:05Z"))).toBe("rata-2027-01-02-0304.jsonl.gz");
  });
  it("keeps the newest copies and never touches other files", () => {
    const day = (n: number) => `rata-2027-01-0${n}-0217.jsonl.gz`;
    const files = [day(3), "notes.txt", day(1), "rata-old.zip", day(2), `${day(1)}.part`];
    expect(oldCopies(files, 2)).toEqual([day(1)]);
    expect(oldCopies(files, 3)).toEqual([]);
  });
  it("puts parents before children and allows a table to point to itself", () => {
    const order = parentsFirst(
      ["lesson", "course", "user"],
      [
        { child: "lesson", parent: "course" },
        { child: "course", parent: "user" },
        { child: "user", parent: "user" },
      ],
    );
    expect(order).toEqual(["user", "course", "lesson"]);
  });
  it("stops when tables point at each other, or a name looks wrong", () => {
    const circle = [
      { child: "a", parent: "b" },
      { child: "b", parent: "a" },
    ];
    expect(() => parentsFirst(["a", "b"], circle)).toThrow("point at each other");
    expect(() => quoted('user"; DROP')).toThrow("Unexpected table name");
  });
});
