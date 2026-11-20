import { describe, expect, test } from "vitest";
import {
  DISPLAY_TARGET_DOMAIN,
  canonicalJson,
  displaySeekTargetSha256,
  parseCanonicalInteger,
  rationalToSeconds,
  targetInsideChapter,
  targetInsideChapterAsSent,
  type MediaDisplayBinding,
  type MediaDisplayRational,
} from "./mediaDisplayTarget";

/**
 * The shared parity vector.  The Runtime owns the same rule; the Python and
 * the TypeScript owners must agree on this digest, so the acceptance side
 * never needs an acceptance specific hash.
 */
const BINDING: MediaDisplayBinding = {
  taskId: "media_task_" + "a".repeat(32),
  taskRevision: 1,
  sourceIdentity: "portal:bilibili:BV11fixture:41828944992:p1",
  sourceBindingId: "00000000-0000-4000-8000-0000000000aa",
  sourceMediaSha256: "1".repeat(64),
  dependencyGeneration: "depgen_" + "c".repeat(64),
  semanticGenerationId: "00000000-0000-4000-8000-0000000000bb",
  evidenceCatalogSha256: "6".repeat(64),
  derivativeSha256: "2".repeat(64),
  providerReceiptSha256: "3".repeat(64),
  authorityEpoch: 1,
};

const TARGET: MediaDisplayRational = { numerator: "3", denominator: "2" };

describe("the display seek target owner", () => {
  test("matches the shared parity vector", async () => {
    const digest = await displaySeekTargetSha256({
      binding: BINDING,
      displayGenerationId: "11111111-2222-4333-8444-555555555555",
      manifestSha256: "4".repeat(64),
      chapterId: "chapter_" + "0".repeat(16),
      frameId: "00000000-0000-4000-8000-000000000064",
      seekTarget: TARGET,
    });
    expect(digest).toBe("bf0f8b6f4ab18a0342897eb90e6a79a4a445b46a3214158d61785413d0b4ed48");
  });

  test("the domain separator carries exactly one line feed", () => {
    expect(DISPLAY_TARGET_DOMAIN).toBe("navia-display-seek-target/v1\n");
  });

  test("the canonical form sorts the keys and omits the whitespace", () => {
    expect(canonicalJson({ b: 1, a: "é" })).toBe('{"a":"é","b":1}');
  });
});

describe("the rational boundary", () => {
  test("a non canonical integer is refused", () => {
    expect(() => parseCanonicalInteger("01")).toThrow();
    expect(() => parseCanonicalInteger("-0")).toThrow();
    expect(parseCanonicalInteger("0")).toBe(0n);
  });

  test("the seconds conversion keeps the exact rational", () => {
    const converted = rationalToSeconds(TARGET);
    expect(converted.seconds).toBe(1.5);
    expect(converted.roundedMs).toBe(1500);
  });

  test("the chapter window is half open", () => {
    expect(targetInsideChapter({ numerator: "0", denominator: "1" }, { startMs: 0, endMs: 100 })).toBe(true);
    expect(targetInsideChapter({ numerator: "100", denominator: "1" }, { startMs: 0, endMs: 100 })).toBe(false);
    expect(targetInsideChapter({ numerator: "4999", denominator: "10000" }, { startMs: 500, endMs: 501 })).toBe(false);
    expect(targetInsideChapter({ numerator: "5001", denominator: "10000" }, { startMs: 500, endMs: 501 })).toBe(true);
  });

  test("a legal sub-millisecond sent target is not rounded to the chapter end", () => {
    const target = { numerator: "2499", denominator: "2500" };
    expect(rationalToSeconds(target).seconds).toBe(0.9996);
    expect(targetInsideChapterAsSent(target, { startMs: 0, endMs: 1000 })).toBe(true);
  });

  test("a sent double at the exclusive end is refused even when exact intent is inside", () => {
    const target = { numerator: (2n ** 60n - 1n).toString(), denominator: (2n ** 60n).toString() };
    expect(targetInsideChapter(target, { startMs: 0, endMs: 1000 })).toBe(true);
    expect(rationalToSeconds(target).seconds).toBe(1);
    expect(targetInsideChapterAsSent(target, { startMs: 0, endMs: 1000 })).toBe(false);
  });

  test("exact intent must also be inside when conversion rounds onto the start", () => {
    const target = { numerator: (2n ** 60n - 1n).toString(), denominator: (2n ** 60n).toString() };
    expect(rationalToSeconds(target).seconds).toBe(1);
    expect(targetInsideChapterAsSent(target, { startMs: 1000, endMs: 2000 })).toBe(false);
  });

  test("non-binary chapter boundaries are compared to the exact sent double", () => {
    // 0.3 as a double is 5404319552844595 / 18014398509481984,
    // strictly below 300 ms. It is inside an ending window, not a starting one.
    expect(targetInsideChapterAsSent({ numerator: "3", denominator: "10" }, { startMs: 300, endMs: 400 })).toBe(false);
    const belowEnd = { numerator: "29999999999999999", denominator: "100000000000000000" };
    expect(rationalToSeconds(belowEnd).seconds).toBe(0.3);
    expect(targetInsideChapterAsSent(belowEnd, { startMs: 0, endMs: 300 })).toBe(true);
  });
});
