import { describe, expect, it } from "vitest";
import { coverUrl } from "../src/modules/media/cloudinary";
describe("coverUrl", () => {
  it("crops to 16:9, compresses, and keeps the public id", () => {
    expect(coverUrl("demo", "elearn/a/b")).toBe(
      "https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,w_800,h_450,q_auto,f_auto/elearn/a/b",
    );
  });
});