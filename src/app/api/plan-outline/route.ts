import { NextResponse } from "next/server";
import { z } from "zod";
import { GeminiApiError, planSemanticOutline } from "@/lib/gemini/client";

export const maxDuration = 30;

const bodySchema = z.object({
  slides: z
    .array(
      z.object({
        page: z.number().int().positive(),
        snippet: z.string().max(400),
        hasVisuals: z.boolean().optional().default(false),
      }),
    )
    .min(1)
    .max(80),
  startPage: z.number().int().positive(),
  endPage: z.number().int().positive(),
  languagePref: z.enum(["th_en", "auto"]).default("th_en"),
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
  if (!parsed.success || parsed.data.endPage < parsed.data.startPage) {
    return fail("Invalid outline planning payload.", "BAD_REQUEST", 400);
  }

  try {
    const plan = await planSemanticOutline(
      parsed.data.slides,
      parsed.data.startPage,
      parsed.data.endPage,
      parsed.data.languagePref,
      req.signal,
    );
    return NextResponse.json(plan);
  } catch (err) {
    if (err instanceof GeminiApiError) {
      return fail(err.message, err.code, err.status, err.hint);
    }
    return fail("Outline planning failed.", "OUTLINE_ERROR", 500);
  }
}
