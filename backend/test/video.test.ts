import { describe, expect, it } from "vitest";
import { toVideoInfo, validateVtt } from "../src/modules/media/video";

const GOOD = "WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nHello and welcome.\n\n01:02.000 --> 01:04.000\nSecond line.\n";

describe("caption files", () => {
  it("accepts a normal file, with or without hours, and Windows line endings", () => {
    expect(validateVtt(GOOD)).toEqual({ ok: true, cues: 2 });
    expect(validateVtt(GOOD.replace(/\n/g, "\r\n")).ok).toBe(true);
    expect(validateVtt("\uFEFFWEBVTT - title\n\n00:00:00.000 --> 00:00:01.000 align:start\nHi").ok).toBe(true);
  });
  it("refuses a file that is not WebVTT, has no captions, or has a broken timing line", () => {
    expect(validateVtt("1\n00:00:01,000 --> 00:00:02,000\nSRT style")).toMatchObject({ ok: false });
    expect(validateVtt("WEBVTT\n\nJust text")).toMatchObject({ ok: false });
    expect(validateVtt("WEBVTT\n\n00:00:01.000 --> nonsense\nHi")).toMatchObject({ ok: false });
    expect(validateVtt("WEBVTT\n\n0:1.0 --> 0:2.0\nHi")).toMatchObject({ ok: false });
  });
  it("refuses files that are too big or have too many captions", () => {
    expect(validateVtt("WEBVTT\n" + "x".repeat(500_001)).ok).toBe(false);
    const many = "WEBVTT\n\n" + "00:00:01.000 --> 00:00:02.000\nx\n\n".repeat(5001);
    expect(validateVtt(many)).toMatchObject({ ok: false });
  });
});

describe("what the publish checker is told about a video", () => {
  const row = { captions: GOOD, transcript: "Text", audioDescription: "not_needed", visualDescription: null };
  it("reports captions, transcript and the visual statement", () => {
    expect(toVideoInfo(row)).toEqual({ hasCaptions: true, hasTranscript: true, audioDescription: "not_needed" });
  });
  it("treats blanks as missing, and an unanswered visual question as null", () => {
    expect(toVideoInfo({ captions: "  ", transcript: null, audioDescription: null, visualDescription: null })).toEqual({
      hasCaptions: false, hasTranscript: false, audioDescription: null,
    });
  });
  it("only accepts a text alternative when there is text", () => {
    expect(toVideoInfo({ ...row, audioDescription: "text_alternative", visualDescription: "  " }).audioDescription).toBeNull();
    expect(toVideoInfo({ ...row, audioDescription: "text_alternative", visualDescription: "A chart" }).audioDescription).toBe("text_alternative");
  });
});