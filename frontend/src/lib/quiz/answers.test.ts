import { describe, expect, it } from "vitest";
import { isAnswerType, toAnswer } from "./answers";

describe("form values to an answer", () => {
  it("single choice takes the first value, or nothing", () => {
    expect(toAnswer("single", ["a"])).toBe("a");
    expect(toAnswer("single", [])).toBeNull();
  });
  it("multiple choice keeps every value, and none means no answer", () => {
    expect(toAnswer("multiple", ["a", "c"])).toEqual(["a", "c"]);
    expect(toAnswer("multiple", [])).toBeNull();
  });
  it("true or false becomes a real boolean", () => {
    expect(toAnswer("truefalse", ["true"])).toBe(true);
    expect(toAnswer("truefalse", ["false"])).toBe(false);
    expect(toAnswer("truefalse", ["maybe"])).toBeNull();
    expect(toAnswer("truefalse", [])).toBeNull();
  });
  it("short text keeps what was typed, and blank means no answer", () => {
    expect(toAnswer("short", [" Kigali "])).toBe(" Kigali ");
    expect(toAnswer("short", ["   "])).toBeNull();
    expect(toAnswer("short", [])).toBeNull();
  });
  it("recognises only the four question types", () => {
    expect(["single", "multiple", "truefalse", "short"].every(isAnswerType)).toBe(true);
    expect(isAnswerType("essay")).toBe(false);
    expect(isAnswerType(undefined)).toBe(false);
  });
});