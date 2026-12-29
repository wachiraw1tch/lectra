import { NextResponse } from "next/server";
import { z } from "zod";
import { GeminiApiError, streamSelectionTutor } from "@/lib/gemini/client";

export const maxDuration = 60;

const bodySchema = z.object({
  selectedText: z.string().trim().min(4).max(1500),
  followUpQuestion: z.string().trim().max(500).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        text: z.string().max(4000),
      }),
    )
    .max(6)
    .optional(),
  languagePref: z.enum(["th_en", "auto"]).optional(),
  moduleContext: z.object({
    lessonTitle: z.string().max(300).optional(),
    moduleTitle: z.string().min(1).max(300),
    coreSummary: z.string().max(3000).default(""),
    coreKeyPoints: z.array(z.string().max(1500)).max(12).default([]),
    deepDive: z.string().max(6000).default(""),
    workedExample: z.string().max(2500).optional(),
  }),
});

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON.", code: "BAD_REQUEST" },
      { status: 400 },
    );
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please select at least 4 characters of lesson text.", code: "BAD_REQUEST" },
      { status: 400 },
    );
  }

  try {
    const stream = await streamSelectionTutor(parsed.data, req.signal);
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch (err) {
    if (err instanceof GeminiApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code, hint: err.hint },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { error: "Could not explain this selection right now.", code: "TUTOR_ERROR" },
      { status: 500 },
    );
  }
}
