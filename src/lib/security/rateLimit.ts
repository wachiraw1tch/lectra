import { NextResponse } from "next/server";

export const GEMINI_KEY_HEADER = "x-gemini-api-key";

export type RateLimitBucket = "outline" | "lesson" | "ask";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  bypassedByok: boolean;
}

const DEFAULT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_TRACKED_KEYS = 2000;

const globalRateStore = globalThis as typeof globalThis & {
  __lectraRateLimitStore?: Map<string, number[]>;
};

const rateLimitStore: Map<string, number[]> = (globalRateStore.__lectraRateLimitStore ??=
  new Map());

/**
 * Extracts and validates an optional BYOK Gemini API key from the `x-gemini-api-key`
 * request header. Never logs or echoes the raw key value.
 */
export function extractByokKey(req: Request): { key?: string; error?: string } {
  const raw = req.headers.get(GEMINI_KEY_HEADER);
  if (!raw || !raw.trim()) {
    return { key: undefined };
  }
  const trimmed = raw.trim();
  if (trimmed.length < 20 || trimmed.length > 256 || !/^[\x21-\x7E]+$/.test(trimmed)) {
    return {
      error: "Invalid x-gemini-api-key header format. Please paste a valid Gemini API key.",
    };
  }
  return { key: trimmed };
}

/** Extracts a normalized client IP from common reverse-proxy headers. */
export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  return "127.0.0.1";
}

function pruneStore(now: number, windowMs: number): void {
  if (rateLimitStore.size <= MAX_TRACKED_KEYS) return;
  const cutoff = now - windowMs;
  for (const [key, timestamps] of rateLimitStore.entries()) {
    const recent = timestamps.filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      rateLimitStore.delete(key);
    } else {
      rateLimitStore.set(key, recent);
    }
  }
}

/**
 * Pure sliding-window counter check for a specific IP & bucket.
 * Exported separately so unit tests can exercise it directly with synthetic timestamps.
 */
export function checkSlidingWindow(
  bucketKey: string,
  limit: number,
  windowMs = DEFAULT_WINDOW_MS,
  now = Date.now(),
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  pruneStore(now, windowMs);
  const cutoff = now - windowMs;
  const existing = rateLimitStore.get(bucketKey) ?? [];
  const recent = existing.filter((ts) => ts > cutoff);

  if (recent.length >= limit) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitStore.set(bucketKey, recent);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  recent.push(now);
  rateLimitStore.set(bucketKey, recent);
  return {
    allowed: true,
    remaining: Math.max(0, limit - recent.length),
    retryAfterSec: 0,
  };
}

/**
 * Enforces a per-IP sliding-window rate limit on an API route.
 * Automatically bypasses public demo IP limits when the caller provides a valid BYOK key.
 */
export function enforceRateLimit(
  req: Request,
  bucket: RateLimitBucket,
  limit: number,
  windowMs = DEFAULT_WINDOW_MS,
  hasByok = false,
): RateLimitResult {
  if (hasByok) {
    return {
      allowed: true,
      remaining: limit,
      retryAfterSec: 0,
      bypassedByok: true,
    };
  }

  const ip = getClientIp(req);
  const res = checkSlidingWindow(`${bucket}:${ip}`, limit, windowMs);
  return { ...res, bypassedByok: false };
}

/** Builds a clean HTTP 429 response with Retry-After and bilingual Thai/English guidance. */
export function buildRateLimitResponse(retryAfterSec: number, limit: number): NextResponse {
  return NextResponse.json(
    {
      error: `คำขอเกินโควตาทดลองชั่วคราว กรุณารอ ${retryAfterSec} วินาที (Public demo rate limit reached — retry in ${retryAfterSec}s).`,
      code: "DEMO_RATE_LIMITED",
      hint: "ใส่ Gemini API Key ของคุณเองผ่านปุ่ม 'API Key' ด้านบนเพื่อใช้งานต่อทันทีโดยไม่ติดจำกัด หรือลองดูบทเรียนตัวอย่าง 0ms (Add your own key via 'API Key' to bypass limits).",
      retryAfterSec,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSec),
        "X-RateLimit-Limit": String(limit),
        "X-RateLimit-Remaining": "0",
      },
    },
  );
}

// ============================================================================
// Payload Size Guardrails (Base64 Per-Slide & Total Request Body Caps)
// ============================================================================

export const MAX_REQUEST_BODY_BYTES = 10 * 1024 * 1024; // 10 MB total request body cap
export const MAX_TEXT_ROUTE_BODY_BYTES = 1 * 1024 * 1024; // 1 MB cap for text-only routes
export const MAX_SLIDE_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB per slide image
export const MAX_SLIDE_BASE64_CHARS = Math.ceil((MAX_SLIDE_IMAGE_BYTES * 4) / 3) + 4;

/** Computes the decoded binary byte size of a raw base64 string (or data URL). */
export function estimateBase64Bytes(raw: string): number {
  const stripped = raw.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
  if (!stripped) return 0;
  let padding = 0;
  if (stripped.endsWith("==")) padding = 2;
  else if (stripped.endsWith("=")) padding = 1;
  return Math.max(0, Math.floor((stripped.length * 3) / 4) - padding);
}

/**
 * Reads and parses a JSON request body while strictly enforcing a maximum UTF-8 byte cap.
 * Returns HTTP 413 (`PAYLOAD_TOO_LARGE`) before or after buffering if the body exceeds `maxBytes`,
 * and HTTP 400 (`BAD_REQUEST`) on malformed JSON.
 */
export async function readBoundedJsonBody(
  req: Request,
  maxBytes = MAX_REQUEST_BODY_BYTES,
): Promise<{ ok: true; json: unknown } | { ok: false; response: NextResponse }> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      const limitMb = (maxBytes / (1024 * 1024)).toFixed(0);
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: `ขนาดคำขอใหญ่เกินกำหนด (สูงสุด ${limitMb}MB) — Request body exceeds the ${limitMb}MB limit.`,
            code: "PAYLOAD_TOO_LARGE",
            hint: "Try selecting fewer slides per session or compressing large images in your PDF.",
          },
          { status: 413 },
        ),
      };
    }
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Could not read request body.", code: "BAD_REQUEST" },
        { status: 400 },
      ),
    };
  }

  const actualBytes = new TextEncoder().encode(rawText).byteLength;
  if (actualBytes > maxBytes) {
    const limitMb = (maxBytes / (1024 * 1024)).toFixed(0);
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `ขนาดคำขอใหญ่เกินกำหนด (สูงสุด ${limitMb}MB) — Request body exceeds the ${limitMb}MB limit.`,
          code: "PAYLOAD_TOO_LARGE",
          hint: "Try selecting fewer slides per session or compressing large images in your PDF.",
        },
        { status: 413 },
      ),
    };
  }

  try {
    return { ok: true, json: JSON.parse(rawText) as unknown };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request body must be valid JSON.", code: "BAD_REQUEST" },
        { status: 400 },
      ),
    };
  }
}

/**
 * Inspects an incoming `slides` array for oversized base64 images (`> 1.5MB` decoded per slide
 * or `> 10MB` combined decoded image payload). Returns an error string when exceeded.
 */
export function validateSlideImagePayloadSizes(
  slides: unknown,
  maxPerSlideBytes = MAX_SLIDE_IMAGE_BYTES,
  maxTotalBytes = MAX_REQUEST_BODY_BYTES,
): string | null {
  if (!Array.isArray(slides)) return null;
  let totalImageBytes = 0;

  for (let i = 0; i < slides.length; i++) {
    const sl = slides[i];
    if (!sl || typeof sl !== "object") continue;
    const rec = sl as { page?: unknown; imageBase64?: unknown; base64?: unknown };
    const b64 =
      typeof rec.imageBase64 === "string"
        ? rec.imageBase64
        : typeof rec.base64 === "string"
          ? rec.base64
          : "";
    if (!b64) continue;
    const bytes = estimateBase64Bytes(b64);
    if (bytes > maxPerSlideBytes) {
      const pageLabel = typeof rec.page === "number" ? `Slide ${rec.page}` : `Slide #${i + 1}`;
      return `${pageLabel} image exceeds the 1.5MB per-slide limit (${(bytes / (1024 * 1024)).toFixed(2)}MB).`;
    }
    totalImageBytes += bytes;
    if (totalImageBytes > maxTotalBytes) {
      return "Combined slide images exceed the 10MB total payload limit.";
    }
  }
  return null;
}
