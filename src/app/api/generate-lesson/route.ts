import { NextResponse } from "next/server";
import { z } from "zod";
import { GeminiApiError, generateLessonFromSlides } from "@/lib/gemini/client";
import {
  buildRateLimitResponse,
  enforceRateLimit,
  extractByokKey,
  MAX_REQUEST_BODY_BYTES,
  MAX_SLIDE_BASE64_CHARS,
  readBoundedJsonBody,
  validateSlideImagePayloadSizes,
} from "@/lib/security/rateLimit";

export const maxDuration = 300;

const LESSON_RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_SLIDES_PER_REQUEST = 20;
const MAX_DECK_RANGE_SLIDES = 60;

const slideSchema = z
  .object({
    page: z.number().int().min(1).max(2000),
    hasVisuals: z.boolean().optional(),
    imageBase64: z.string().min(10).max(MAX_SLIDE_BASE64_CHARS).optional(),
    base64: z.string().min(10).max(MAX_SLIDE_BASE64_CHARS).optional(),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
    extractedText: z.string().max(12_000).optional(),
  })
  .refine(
    (sl) => Boolean(sl.imageBase64 || sl.base64 || sl.extractedText?.trim()),
    { message: "Each slide must provide either an image or extracted text." },
  );

const bodySchema = z.object({
  slides: z.array(slideSchema).min(1).max(MAX_SLIDES_PER_REQUEST),
  mode: z.enum(["exam_focus", "deep_mastery"]),
  languagePref: z.enum(["th_en", "auto"]).default("th_en"),
  previousContext: z
    .object({
      lessonTitle: z.string().min(1).max(400),
      coveredModuleTitles: z.array(z.string().max(300)).max(80),
      detectedLanguage: z.string().max(40).optional(),
    })
    .optional(),
  batchInfo: z
    .object({
      batchIndex: z.number().int().min(1).max(30),
      totalBatches: z.number().int().min(1).max(30),
      pageStart: z.number().int().min(1).max(2000),
      pageEnd: z.number().int().min(1).max(2000),
      topicFocus: z.string().max(600).optional(),
    })
    .refine(
      (b) => b.pageEnd >= b.pageStart && b.pageEnd - b.pageStart + 1 <= MAX_DECK_RANGE_SLIDES,
      { message: `Batch slide range must be between 1 and ${MAX_DECK_RANGE_SLIDES} pages.` },
    )
    .optional(),
  courseOutline: z.string().max(4000).optional(),
  globalTitle: z.string().max(300).optional(),
  topicFocus: z.string().max(600).optional(),
  allBatchTopics: z.array(z.string().max(400)).max(30).optional(),
  telemetry: z
    .object({
      visionSlidesCount: z.number().int().min(0).max(MAX_SLIDES_PER_REQUEST),
      textOnlySlidesCount: z.number().int().min(0).max(MAX_SLIDES_PER_REQUEST),
    })
    .optional(),
});

function fail(error: string, code: string, status: number, hint?: string) {
  return NextResponse.json({ error, code, hint }, { status });
}

export async function POST(req: Request) {
  const byok = extractByokKey(req);
  if (byok.error) {
    return fail(byok.error, "INVALID_BYOK_KEY", 400);
  }

  const rl = enforceRateLimit(req, "lesson", LESSON_RATE_LIMIT, RATE_WINDOW_MS, Boolean(byok.key));
  if (!rl.allowed) {
    return buildRateLimitResponse(rl.retryAfterSec, LESSON_RATE_LIMIT);
  }

  const bodyResult = await readBoundedJsonBody(req, MAX_REQUEST_BODY_BYTES);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  // Enforce strict per-slide (<= 1.5MB) and total image payload (<= 10MB) caps with HTTP 413.
  const rawBody = bodyResult.json;
  if (rawBody && typeof rawBody === "object" && "slides" in rawBody) {
    const sizeErr = validateSlideImagePayloadSizes((rawBody as { slides?: unknown }).slides);
    if (sizeErr) {
      return fail(
        sizeErr,
        "PAYLOAD_TOO_LARGE",
        413,
        "Keep each slide image under 1.5MB and total request body under 10MB.",
      );
    }
  }

  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return fail(
      `Invalid request: provide 1–${MAX_SLIDES_PER_REQUEST} slides (image or text), a valid learning mode, and bounded payload fields.`,
      "BAD_REQUEST",
      400,
    );
  }
  try {
    const { lesson, usedModel, telemetry, batchTelemetry } = await generateLessonFromSlides(
      parsed.data.slides,
      parsed.data.mode,
      parsed.data.languagePref,
      {
        previousContext: parsed.data.previousContext,
        batchInfo: parsed.data.batchInfo,
        courseOutline: parsed.data.courseOutline,
        globalTitle: parsed.data.globalTitle,
        topicFocus: parsed.data.topicFocus ?? parsed.data.batchInfo?.topicFocus,
        allBatchTopics: parsed.data.allBatchTopics,
        telemetry: parsed.data.telemetry,
        signal: req.signal,
        apiKeyOverride: byok.key,
      },
    );
    return NextResponse.json({ lesson, usedModel, telemetry, batchTelemetry });
  } catch (err) {
    if (err instanceof GeminiApiError) {
      return fail(err.message, err.code, err.status, err.hint);
    }
    return fail("Unexpected server error while generating the lesson.", "INTERNAL_ERROR", 500);
  }
}
