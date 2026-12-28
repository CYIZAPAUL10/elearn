import { describe, expect, it } from "vitest";
import { findCourses, parseSort } from "./catalog";

const courses = [
  { title: "Screen readers", description: "Use NVDA every day.", estimatedMinutes: 90 },
  { title: "Braille basics", description: "", estimatedMinutes: null },
  { title: "Français facile", description: "Read with a screen magnifier.", estimatedMinutes: 30 },
];
const titles = (query: string, sort = "newest") => findCourses(courses, query, parseSort(sort)).map((c) => c.title);

describe("findCourses", () => {
  it("returns every course in the original order when nothing is typed", () => {
    expect(titles("  ")).toEqual(["Screen readers", "Braille basics", "Français facile"]);
  });

  it("needs every word, in the title or the description, and ignores capitals and accents", () => {
    expect(titles("SCREEN")).toEqual(["Screen readers", "Français facile"]);
    expect(titles("nvda screen")).toEqual(["Screen readers"]);
    expect(titles("francais")).toEqual(["Français facile"]);
    expect(titles("robots")).toEqual([]);
  });

  it("sorts by title or by length, with unknown lengths last", () => {
    expect(titles("", "title")).toEqual(["Braille basics", "Français facile", "Screen readers"]);
    expect(titles("", "shortest")).toEqual(["Français facile", "Screen readers", "Braille basics"]);
  });

  it("falls back to newest for an unknown order", () => {
    expect(parseSort("toString")).toBe("newest");
    expect(parseSort(undefined)).toBe("newest");
  });
});
