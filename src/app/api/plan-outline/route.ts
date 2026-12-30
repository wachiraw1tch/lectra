import { NextResponse } from "next/server";
import { z } from "zod";
import { GeminiApiError, planSemanticOutline } from "@/lib/gemini/client";
import {
  buildRateLimitResponse,
  enforceRateLimit,
  extractByokKey,
  MAX_TEXT_ROUTE_BODY_BYTES,
  readBoundedJsonBody,
} from "@/lib/security/rateLimit";

export const maxDuration = 30;

const OUTLINE_RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_SLIDES = 60;

const bodySchema = z
  .object({
    slides: z
      .array(
        z.object({
          page: z.number().int().min(1).max(2000),
          snippet: z.string().max(400),
          hasVisuals: z.boolean().optional().default(false),
        }),
      )
      .min(1)
      .max(MAX_SLIDES),
    startPage: z.number().int().min(1).max(2000),
    endPage: z.number().int().min(1).max(2000),
    languagePref: z.enum(["th_en", "auto"]).default("th_en"),
  })
  .refine(
    (d) => d.endPage >= d.startPage && d.endPage - d.startPage + 1 <= MAX_SLIDES,
    { message: `Selected slide range must be between 1 and ${MAX_SLIDES} pages.` },
  );

function fail(error: string, code: string, status: number, hint?: string) {
  return NextResponse.json({ error, code, hint }, { status });
}

export async function POST(req: Request) {
  const byok = extractByokKey(req);
  if (byok.error) {
    return fail(byok.error, "INVALID_BYOK_KEY", 400);
  }

  const rl = enforceRateLimit(req, "outline", OUTLINE_RATE_LIMIT, RATE_WINDOW_MS, Boolean(byok.key));
  if (!rl.allowed) {
    return buildRateLimitResponse(rl.retryAfterSec, OUTLINE_RATE_LIMIT);
  }

  const bodyResult = await readBoundedJsonBody(req, MAX_TEXT_ROUTE_BODY_BYTES);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  const parsed = bodySchema.safeParse(bodyResult.json);
  if (!parsed.success) {
    return fail(
      `Invalid outline planning payload: provide 1–${MAX_SLIDES} slides with valid page bounds.`,
      "BAD_REQUEST",
      400,
    );
  }

  try {
    const plan = await planSemanticOutline(
      parsed.data.slides,
      parsed.data.startPage,
      parsed.data.endPage,
      parsed.data.languagePref,
      req.signal,
      byok.key,
    );
    return NextResponse.json(plan);
  } catch (err) {
    if (err instanceof GeminiApiError) {
      return fail(err.message, err.code, err.status, err.hint);
    }
    return fail("Outline planning failed.", "OUTLINE_ERROR", 500);
  }
}
