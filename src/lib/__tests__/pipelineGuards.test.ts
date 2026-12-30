import { describe, expect, it } from "vitest";
import { createPageBatches } from "@/lib/lesson/mergeBatches";
import { normalizeSemanticBatches } from "@/lib/gemini/client";
import {
  checkSlidingWindow,
  enforceRateLimit,
  estimateBase64Bytes,
  extractByokKey,
  MAX_REQUEST_BODY_BYTES,
  MAX_SLIDE_IMAGE_BYTES,
  readBoundedJsonBody,
  validateSlideImagePayloadSizes,
} from "@/lib/security/rateLimit";
import {
  isIncompleteLibraryRecord,
  resolveRecordCompleteness,
} from "@/lib/storage/lessonDb";

describe("Dynamic batch chunking & tail-merge", () => {
  it("keeps Batch 1 at 3 slides and merges a 1-slide leftover tail on a 34-slide deck", () => {
    // 1..3 (3), 4..9 (6), 10..15 (6), 16..21 (6), 22..27 (6), 28..33 (6) + leftover [34] -> merged into 28..34
    const batches = createPageBatches(1, 34, 6, 3);

    expect(batches).toHaveLength(6);
    expect(batches.map((b) => [b.pageStart, b.pageEnd])).toEqual([
      [1, 3],
      [4, 9],
      [10, 15],
      [16, 21],
      [22, 27],
      [28, 34],
    ]);
    expect(batches.every((b, idx) => b.batchIndex === idx + 1 && b.totalBatches === 6)).toBe(true);
  });

  it("merges a 2-slide leftover tail into the preceding batch, but preserves a 3-slide tail", () => {
    // 11 slides: [1..3], [4..9] + leftover [10..11] (2 slides) -> merged into [4..11]
    const merged2 = createPageBatches(1, 11, 6, 3);
    expect(merged2.map((b) => [b.pageStart, b.pageEnd])).toEqual([
      [1, 3],
      [4, 11],
    ]);

    // 12 slides: [1..3], [4..9], [10..12] (3 slides > tail-merge threshold of 2 -> kept separate)
    const kept3 = createPageBatches(1, 12, 6, 3);
    expect(kept3.map((b) => [b.pageStart, b.pageEnd])).toEqual([
      [1, 3],
      [4, 9],
      [10, 12],
    ]);
  });

  it("handles small decks (<= 3 slides) and non-1 start pages cleanly", () => {
    expect(createPageBatches(1, 2, 6, 3)).toEqual([
      { batchIndex: 1, totalBatches: 1, pageStart: 1, pageEnd: 2 },
    ]);

    const offset = createPageBatches(10, 20, 6, 3);
    expect(offset.map((b) => [b.pageStart, b.pageEnd])).toEqual([
      [10, 12],
      [13, 20],
    ]);
  });

  it("normalizes LLM semantic outline batches into contiguous coverage with fast Batch 1 and tail merge", () => {
    const normalized = normalizeSemanticBatches(
      [
        { startSlide: 1, endSlide: 8, topicFocus: "Intro & Basics" }, // too big for Batch 1 -> clamped <= 4
        { startSlide: 10, endSlide: 16, topicFocus: "Locks" }, // gap at 9 -> repaired
        { startSlide: 33, endSlide: 34, topicFocus: "Summary" }, // 2-slide tail -> merged
      ],
      1,
      34,
    );

    // First batch strictly 2..4 slides
    expect(normalized[0].startSlide).toBe(1);
    expect(normalized[0].endSlide).toBeLessThanOrEqual(4);
    expect(normalized[0].endSlide).toBeGreaterThanOrEqual(2);

    // Contiguous coverage with zero gaps or overlaps from 1..34
    for (let i = 1; i < normalized.length; i++) {
      expect(normalized[i].startSlide).toBe(normalized[i - 1].endSlide + 1);
    }
    const last = normalized[normalized.length - 1];
    expect(last.endSlide).toBe(34);
    expect(last.endSlide - last.startSlide + 1).toBeGreaterThanOrEqual(3);
  });
});

describe("Sliding-window rate limiter & BYOK guard", () => {
  it("enforces sliding-window limits and releases capacity as older timestamps expire", () => {
    const bucketKey = "lesson:vitest-sliding-window-1";
    const windowMs = 600_000; // 10 minutes
    const base = 1_800_000_000_000;

    for (let i = 0; i < 20; i++) {
      const res = checkSlidingWindow(bucketKey, 20, windowMs, base + i * 1_000);
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(19 - i);
    }

    // 21st request inside the 10-minute window is blocked with accurate Retry-After
    const blocked = checkSlidingWindow(bucketKey, 20, windowMs, base + 25_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBe(575);

    // Once the very first timestamp (base + 0) slides out of window, 1 slot opens immediately
    const reopened = checkSlidingWindow(bucketKey, 20, windowMs, base + windowMs + 1);
    expect(reopened.allowed).toBe(true);
    expect(reopened.remaining).toBe(0);
  });

  it("isolates per-IP buckets and bypasses limits when BYOK key is provided", () => {
    const reqA = new Request("http://localhost/api/ask-selection", {
      headers: { "x-forwarded-for": "198.51.100.10, 10.0.0.1" },
    });
    const reqB = new Request("http://localhost/api/ask-selection", {
      headers: { "x-forwarded-for": "198.51.100.20" },
    });

    for (let i = 0; i < 3; i++) {
      expect(enforceRateLimit(reqA, "ask", 3, 600_000, false).allowed).toBe(true);
    }
    // IP A is exhausted, IP B is unaffected
    expect(enforceRateLimit(reqA, "ask", 3, 600_000, false).allowed).toBe(false);
    expect(enforceRateLimit(reqB, "ask", 3, 600_000, false).allowed).toBe(true);

    // IP A with BYOK key bypasses demo IP limit
    const byokRes = enforceRateLimit(reqA, "ask", 3, 600_000, true);
    expect(byokRes.allowed).toBe(true);
    expect(byokRes.bypassedByok).toBe(true);
  });

  it("validates x-gemini-api-key header safely without echoing invalid values", () => {
    expect(extractByokKey(new Request("http://localhost/api/test"))).toEqual({ key: undefined });

    const invalid = extractByokKey(
      new Request("http://localhost/api/test", {
        headers: { "x-gemini-api-key": "bad-short-secret" },
      }),
    );
    expect(invalid.key).toBeUndefined();
    expect(invalid.error).toBeDefined();
    expect(invalid.error).not.toContain("bad-short-secret");

    const validKey = "AIzaSyValidTestKeyFormat1234567890";
    expect(
      extractByokKey(
        new Request("http://localhost/api/test", {
          headers: { "x-gemini-api-key": `  ${validKey}  ` },
        }),
      ),
    ).toEqual({ key: validKey });
  });

  it("enforces 1.5MB per-slide base64 image cap and 10MB total request body cap with HTTP 413", async () => {
    // 12 bytes -> 16 base64 chars ("Hello World!")
    expect(estimateBase64Bytes("SGVsbG8gV29ybGQh")).toBe(12);
    expect(estimateBase64Bytes("data:image/jpeg;base64,SGVsbG8=")).toBe(5);

    // Oversized single slide (> 1.5MB decoded)
    const oversizedBase64 = "A".repeat(Math.ceil(((MAX_SLIDE_IMAGE_BYTES + 1024) * 4) / 3));
    const perSlideErr = validateSlideImagePayloadSizes([
      { page: 2, imageBase64: oversizedBase64 },
    ]);
    expect(perSlideErr).toContain("Slide 2");
    expect(perSlideErr).toContain("1.5MB");

    // Normal slide (< 1.5MB) passes
    expect(
      validateSlideImagePayloadSizes([{ page: 1, imageBase64: "A".repeat(100_000) }]),
    ).toBeNull();

    // Request exceeding 10MB Content-Length returns HTTP 413 PAYLOAD_TOO_LARGE
    const hugeReq = new Request("http://localhost/api/generate-lesson", {
      method: "POST",
      headers: { "content-length": String(MAX_REQUEST_BODY_BYTES + 100) },
      body: "{}",
    });
    const res413 = await readBoundedJsonBody(hugeReq, MAX_REQUEST_BODY_BYTES);
    expect(res413.ok).toBe(false);
    if (!res413.ok) {
      expect(res413.response.status).toBe(413);
    }

    // Invalid JSON returns HTTP 400 BAD_REQUEST
    const badJsonReq = new Request("http://localhost/api/generate-lesson", {
      method: "POST",
      body: "{not-valid-json",
    });
    const res400 = await readBoundedJsonBody(badJsonReq, 1024);
    expect(res400.ok).toBe(false);
    if (!res400.ok) {
      expect(res400.response.status).toBe(400);
    }
  });
});

describe("Incomplete cached lesson detection", () => {
  it("flags interrupted lessons from completeness metadata and legacy partial telemetry", () => {
    const baseLesson = {
      id: "lib-1",
      lessonTitle: "OS Slides",
      overview: "",
      detectedLanguage: "th",
      mode: "deep_mastery" as const,
      modules: [
        {
          id: "b1-m1",
          title: "Intro",
          sourceSlides: [1, 2, 3],
          estimatedMinutes: 5,
          coreContent: { summary: "S", keyPoints: [] },
          extraContent: { gapIdentified: "", explanation: "" },
        },
      ],
      quizzes: [],
    };

    // Explicit completeness = false (user refreshed mid-load)
    const partialRecord = {
      pageCount: 34,
      startPage: 1,
      endPage: 34,
      lesson: baseLesson,
      completeness: {
        isComplete: false,
        expectedSlidesCount: 34,
        loadedSlidesCount: 3,
        completedBatches: 1,
        totalBatches: 6,
      },
    };
    expect(isIncompleteLibraryRecord(partialRecord)).toBe(true);
    expect(resolveRecordCompleteness(partialRecord)?.loadedSlidesCount).toBe(3);

    // Complete record
    expect(
      isIncompleteLibraryRecord({
        ...partialRecord,
        completeness: {
          isComplete: true,
          expectedSlidesCount: 34,
          loadedSlidesCount: 34,
          completedBatches: 6,
          totalBatches: 6,
        },
      }),
    ).toBe(false);

    // Legacy record without `completeness` field but with incomplete telemetry (1/6 batches)
    const legacyPartial = {
      pageCount: 34,
      startPage: 1,
      endPage: 34,
      lesson: baseLesson,
      telemetry: {
        totalLatencyMs: 6000,
        timeToFirstBatchMs: 6000,
        modelsUsed: {},
        fallbackCount: 0,
        retryCount: 0,
        healedIssuesCount: 0,
        visionSlidesCount: 1,
        textOnlySlidesCount: 2,
        inputTokens: 1000,
        outputTokens: 500,
        estimatedCostUsd: 0.001,
        estimatedCostThb: 0.03,
        cacheHit: false,
        completedBatches: 1,
        totalBatches: 6,
      },
    };
    expect(isIncompleteLibraryRecord(legacyPartial)).toBe(true);
    expect(resolveRecordCompleteness(legacyPartial)).toMatchObject({
      isComplete: false,
      loadedSlidesCount: 3,
      expectedSlidesCount: 34,
    });
  });
});
