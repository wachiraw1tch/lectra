import { NextResponse } from "next/server";
import { z } from "zod";
import { GeminiApiError, generateLessonFromSlides } from "@/lib/gemini/client";

export const maxDuration = 300;

const slideSchema = z
  .object({
    page: z.number().int().positive(),
    hasVisuals: z.boolean().optional(),
    imageBase64: z.string().min(10).optional(),
    base64: z.string().min(10).optional(),
    mimeType: z.string().optional(),
    extractedText: z.string().max(12000).optional(),
  })
  .refine(
    (sl) => Boolean(sl.imageBase64 || sl.base64 || sl.extractedText?.trim()),
    { message: "Each slide must provide either an image or extracted text." },
  );

const bodySchema = z.object({
  slides: z.array(slideSchema).min(1).max(20),
  mode: z.enum(["exam_focus", "deep_mastery"]),
  languagePref: z.enum(["th_en", "auto"]).default("th_en"),
  previousContext: z
    .object({
      lessonTitle: z.string().min(1),
      coveredModuleTitles: z.array(z.string()),
      detectedLanguage: z.string().optional(),
    })
    .optional(),
  batchInfo: z
    .object({
      batchIndex: z.number().int().positive(),
      totalBatches: z.number().int().positive(),
      pageStart: z.number().int().positive(),
      pageEnd: z.number().int().positive(),
      topicFocus: z.string().max(600).optional(),
    })
    .optional(),
  courseOutline: z.string().max(4000).optional(),
  globalTitle: z.string().max(300).optional(),
  topicFocus: z.string().max(600).optional(),
  allBatchTopics: z.array(z.string().max(400)).max(30).optional(),
  telemetry: z
    .object({
      visionSlidesCount: z.number().int().nonnegative(),
      textOnlySlidesCount: z.number().int().nonnegative(),
    })
    .optional(),
});

function fail(error: string, code: string, status: number, hint?: string) {
  return NextResponse.json({ error, code, hint }, { status });
}

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return fail("Request body must be valid JSON.", "BAD_REQUEST", 400);
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return fail(
      "Invalid request: provide 1-20 slides (image or text), a mode, and a language preference.",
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
