import { GoogleGenAI, ThinkingLevel, type ThinkingConfig } from "@google/genai";
import type {
  BatchInfo,
  BatchPreviousContext,
  LanguagePreference,
  LearningMode,
  LessonPlan,
} from "@/types/lesson";
import { buildSystemPrompt, buildUserPrompt } from "./prompt";
import { getGeminiResponseSchema, normalizeGeminiLesson } from "./schema";

export class GeminiApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public hint?: string,
  ) {
    super(message);
    this.name = "GeminiApiError";
  }
}

export interface SlideInput {
  page: number;
  base64: string;
  mimeType?: string;
  extractedText?: string;
}

export interface GenerateLessonOptions {
  previousContext?: BatchPreviousContext;
  batchInfo?: BatchInfo;
  signal?: AbortSignal;
}

export interface GenerateLessonResult {
  lesson: LessonPlan;
  usedModel: string;
}

const DEFAULT_MODEL_CHAIN = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-helium",
];

// Streaming watchdogs: detect hung/0-byte models in 16s instead of waiting 60s blind.
const TTFT_TIMEOUT_MS = 16_000;
const CHUNK_STALL_TIMEOUT_MS = 14_000;
const EXAM_FOCUS_TOTAL_TIMEOUT_MS = 35_000;
const DEEP_MASTERY_TOTAL_TIMEOUT_MS = 50_000;
const MAX_STREAM_CHARS = 36_000;

const QUOTA_COOLDOWN_MS = 5 * 60 * 1000; // 429 quota / 404: skip for 5 minutes
const SPIKE_503_COOLDOWN_MS = 8_000; // Brief 503 spike: 8s soft cooldown so fast primaries recover quickly
const STALL_TIMEOUT_COOLDOWN_MS = 90_000; // Hung 0-byte timeout: skip for 90s across remaining batches

type CooldownReason = "quota" | "503" | "stall";

// Persist cooldown & learned thinking-level overrides across Next.js dev route reloads.
const globalGeminiStore = globalThis as typeof globalThis & {
  __lectraModelCooldownUntil?: Map<string, { until: number; reason: CooldownReason }>;
  __lectraThinkingOverrides?: Map<string, ThinkingConfig | null>;
};
const modelCooldownUntil = (globalGeminiStore.__lectraModelCooldownUntil ??= new Map());
const thinkingOverrides = (globalGeminiStore.__lectraThinkingOverrides ??= new Map());

function markCooldown(model: string, ms: number, reason: CooldownReason): void {
  const nextUntil = Date.now() + ms;
  const existing = modelCooldownUntil.get(model);
  if (!existing || nextUntil > existing.until) {
    modelCooldownUntil.set(model, { until: nextUntil, reason });
  }
}

function getCooldownRemaining(model: string): { remainingSec: number; reason: CooldownReason } | null {
  const entry = modelCooldownUntil.get(model);
  if (!entry) return null;
  const remainingMs = entry.until - Date.now();
  if (remainingMs <= 0) {
    modelCooldownUntil.delete(model);
    return null;
  }
  return { remainingSec: Math.ceil(remainingMs / 1000), reason: entry.reason };
}

function formatElapsed(startMs: number): string {
  return `${((Date.now() - startMs) / 1000).toFixed(1)}s`;
}

function buildConfiguredModelChain(): string[] {
  const primaryEnv = process.env.GEMINI_MODEL?.trim();
  const fallbackEnv = (process.env.GEMINI_FALLBACK_MODELS ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  if (!primaryEnv && fallbackEnv.length === 0) {
    return [...DEFAULT_MODEL_CHAIN];
  }
  const primary = primaryEnv || DEFAULT_MODEL_CHAIN[0];
  return Array.from(new Set([primary, ...fallbackEnv]));
}

/**
 * Filters out models currently in cooldown so subsequent batches jump straight to
 * healthy fast models. If every model is cooling down, orders them by soonest expiry.
 */
function selectActiveModelChain(configuredChain: string[]): {
  activeChain: string[];
  skipped: { model: string; remainingSec: number; reason: CooldownReason }[];
} {
  const available: string[] = [];
  const skipped: { model: string; remainingSec: number; reason: CooldownReason }[] = [];

  for (const model of configuredChain) {
    const cd = getCooldownRemaining(model);
    if (cd) {
      skipped.push({ model, remainingSec: cd.remainingSec, reason: cd.reason });
    } else {
      available.push(model);
    }
  }

  if (available.length > 0) {
    return { activeChain: available, skipped };
  }

  const sortedByExpiry = [...skipped].sort((a, b) => a.remainingSec - b.remainingSec);
  return {
    activeChain: sortedByExpiry.map((s) => s.model),
    skipped: [],
  };
}

/**
 * Generous yet bounded output caps prevent runaway degeneration loops from burning
 * 60+ seconds while giving Thai `deep_mastery` batches >2x token headroom.
 */
function getMaxOutputTokens(model: string, mode: LearningMode): number | undefined {
  const normalized = model.toLowerCase();
  if (
    normalized.includes("2.5") ||
    normalized.includes("3.") ||
    normalized.includes("3-") ||
    normalized.includes("4-") ||
    normalized.includes("helium") ||
    normalized.includes("omni")
  ) {
    return mode === "deep_mastery" ? 12288 : 6144;
  }
  return undefined;
}

/**
 * Use the lowest supported thinking level for every modern Gemini family so slide
 * explanation & JSON formatting return in ~5–15s instead of hanging in deep reasoning.
 */
function getMinimalThinkingConfig(model: string): ThinkingConfig | undefined {
  if (thinkingOverrides.has(model)) {
    return thinkingOverrides.get(model) ?? undefined;
  }

  const normalized = model.toLowerCase();

  if (normalized.includes("gemini-2.5")) {
    return {
      thinkingBudget: normalized.includes("pro") ? 128 : 0,
    };
  }

  if (
    normalized.includes("gemini-3.7") ||
    normalized.includes("gemini-3.8") ||
    normalized.includes("gemini-3.9") ||
    normalized.includes("pro")
  ) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }

  if (
    normalized.includes("gemini-3") ||
    normalized.includes("helium") ||
    normalized.includes("gemini-4") ||
    normalized.includes("omni")
  ) {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }

  return undefined;
}

/** Detects runaway token repetition loops in streamed JSON before they burn the full timeout. */
function hasRunawayRepetition(text: string): boolean {
  if (text.length > MAX_STREAM_CHARS) return true;
  if (text.length < 480) return false;
  const tail = text.slice(-480);
  // Check repeated punctuation/dash runs (e.g. "--- --- ---") or repeated 12-40 char phrases.
  if (/(?:[-–—]{3,}\s*){8,}/.test(tail)) return true;
  if (/(.{12,48}?)\1{5,}/.test(tail)) return true;
  return false;
}

function getStatusCode(err: unknown): number {
  if (err instanceof GeminiApiError) return err.status;
  const rec = err as { status?: unknown; statusCode?: unknown; code?: unknown } | null;
  if (typeof rec?.status === "number") return rec.status;
  if (typeof rec?.statusCode === "number") return rec.statusCode;
  if (typeof rec?.code === "number") return rec.code;
  const msg = err instanceof Error ? err.message : String(err);
  const match = /\b(400|401|403|404|408|413|429|500|502|503|504)\b/.exec(msg);
  return match ? Number(match[1]) : 0;
}

function isClientCancelled(signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted);
}

function isThinkingConfigError(err: unknown): boolean {
  const status = getStatusCode(err);
  if (status !== 400) return false;
  const text = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    text.includes("thinking level") ||
    text.includes("thinkinglevel") ||
    text.includes("thinking_config") ||
    text.includes("thinkingconfig") ||
    text.includes("thinking budget") ||
    text.includes("thinkingbudget")
  );
}

function isFatalAuthOrPayloadError(err: unknown): boolean {
  const status = getStatusCode(err);
  const text = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (
    status === 401 ||
    status === 403 ||
    text.includes("api key not valid") ||
    text.includes("api_key_invalid") ||
    text.includes("permission_denied")
  ) {
    return true;
  }
  if (
    status === 413 ||
    (status === 400 && (text.includes("too large") || text.includes("payload size")))
  ) {
    return true;
  }
  return false;
}

function isModelNotFoundError(err: unknown): boolean {
  const status = getStatusCode(err);
  const text = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    status === 404 ||
    text.includes("not_found") ||
    text.includes("is not found") ||
    text.includes("is no longer available") ||
    text.includes("is not supported for generatecontent")
  );
}

function isQuotaError(err: unknown): boolean {
  const status = getStatusCode(err);
  const text = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    status === 429 ||
    text.includes("resource_exhausted") ||
    text.includes("quota") ||
    text.includes("rate limit")
  );
}

function isTransientServerError(err: unknown): boolean {
  const status = getStatusCode(err);
  const text = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if ([408, 500, 502, 503, 504].includes(status)) return true;
  return (
    text.includes("unavailable") ||
    text.includes("overloaded") ||
    text.includes("high demand") ||
    text.includes("internal error") ||
    text.includes("etimedout") ||
    text.includes("econnreset") ||
    text.includes("econnrefused") ||
    text.includes("eai_again") ||
    text.includes("fetch failed") ||
    text.includes("network") ||
    text.includes("socket hang up")
  );
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function mapError(err: unknown, attemptedModels: string[]): GeminiApiError {
  if (err instanceof GeminiApiError) return err;
  const raw = err instanceof Error ? err.message : String(err);
  const status = getStatusCode(err);
  const text = raw.toLowerCase();
  const uniqueAttempted = Array.from(new Set(attemptedModels));
  const chainNote =
    uniqueAttempted.length > 1 ? ` Tried models: ${uniqueAttempted.join(" → ")}.` : "";

  if (
    status === 401 ||
    status === 403 ||
    text.includes("api key not valid") ||
    text.includes("api_key_invalid") ||
    text.includes("permission")
  ) {
    return new GeminiApiError(
      "Gemini rejected the API key.",
      "INVALID_API_KEY",
      401,
      "Check GEMINI_API_KEY in .env.local and restart the dev server.",
    );
  }
  if (isQuotaError(err)) {
    return new GeminiApiError(
      "All configured Gemini models hit rate limits or quota.",
      "RATE_LIMITED",
      429,
      `Wait a minute and retry, or add backup models (e.g. gemini-3.1-flash-lite, gemini-3.5-flash-lite) to GEMINI_FALLBACK_MODELS.${chainNote}`,
    );
  }
  if (
    status === 503 ||
    text.includes("unavailable") ||
    text.includes("overloaded") ||
    text.includes("high demand")
  ) {
    return new GeminiApiError(
      "Gemini servers are temporarily overloaded across all configured models.",
      "SERVICE_UNAVAILABLE",
      503,
      `Please try again in a moment.${chainNote}`,
    );
  }
  if (
    status === 504 ||
    text.includes("timed out") ||
    text.includes("timeout") ||
    (err instanceof Error && err.name === "TimeoutError")
  ) {
    return new GeminiApiError(
      "Gemini timed out across all configured models.",
      "GATEWAY_TIMEOUT",
      504,
      `Try again or put fast models (gemini-3.1-flash-lite, gemini-3.5-flash-lite) first in .env.local.${chainNote}`,
    );
  }
  if (isModelNotFoundError(err)) {
    return new GeminiApiError(
      "None of the configured Gemini models were found.",
      "MODEL_NOT_FOUND",
      404,
      `Check GEMINI_MODEL and GEMINI_FALLBACK_MODELS in .env.local (recommended: gemini-3.1-flash-lite).${chainNote}`,
    );
  }
  if (
    status === 413 ||
    (status === 400 && (text.includes("too large") || text.includes("size")))
  ) {
    return new GeminiApiError(
      "The slide images were too large for one request.",
      "PAYLOAD_TOO_LARGE",
      413,
      "Try a smaller page range or a lighter PDF.",
    );
  }
  if (err instanceof SyntaxError) {
    return new GeminiApiError(
      "The AI returned incomplete or malformed JSON.",
      "BAD_AI_RESPONSE",
      502,
      `Try again or switch to Exam Focus mode.${chainNote}`,
    );
  }
  return new GeminiApiError(
    `Gemini request failed across all configured models: ${raw.slice(0, 260)}`,
    "GEMINI_ERROR",
    502,
    `Try again in a moment.${chainNote}`,
  );
}

interface StreamAttemptResult {
  text: string;
  finishReason?: string;
  ttftMs: number | null;
}

/**
 * Streams a Gemini response with 3 fast watchdogs so hung models fail in ~14s instead
 * of blocking for 60+ seconds:
 * 1. First-token (TTFT) watchdog: aborts if 0 bytes arrive within 14s.
 * 2. Inter-chunk stall watchdog: aborts if stream goes silent for 14s mid-response.
 * 3. Hard total timeout + runaway repetition detector.
 */
async function streamGenerateJson(
  ai: GoogleGenAI,
  model: string,
  parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[],
  systemInstruction: string,
  responseSchema: object,
  maxOutputTokens: number | undefined,
  thinkingConfig: ThinkingConfig | undefined,
  totalTimeoutMs: number,
  clientSignal?: AbortSignal,
): Promise<StreamAttemptResult> {
  const attemptStart = Date.now();
  const localController = new AbortController();
  let watchdogReason: string | null = null;
  let ttftMs: number | null = null;

  const abortWithReason = (reason: string) => {
    if (!watchdogReason) watchdogReason = reason;
    localController.abort(new DOMException(reason, "TimeoutError"));
  };

  let stallTimer = setTimeout(
    () => abortWithReason(`No first token within ${TTFT_TIMEOUT_MS / 1000}s (TTFT timeout)`),
    TTFT_TIMEOUT_MS,
  );
  const totalTimer = setTimeout(
    () => abortWithReason(`Exceeded total ${totalTimeoutMs / 1000}s timeout`),
    totalTimeoutMs,
  );

  const onClientAbort = () => {
    localController.abort(new DOMException("Aborted", "AbortError"));
  };
  clientSignal?.addEventListener("abort", onClientAbort, { once: true });

  const clearAllTimers = () => {
    clearTimeout(stallTimer);
    clearTimeout(totalTimer);
    clientSignal?.removeEventListener("abort", onClientAbort);
  };

  try {
    const stream = await ai.models.generateContentStream({
      model,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema,
        temperature: 0.35,
        ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
        ...(thinkingConfig !== undefined ? { thinkingConfig } : {}),
        abortSignal: localController.signal,
      },
    });

    let fullText = "";
    let finishReason: string | undefined;
    let lastRepetitionCheckLen = 0;

    for await (const chunk of stream) {
      if (ttftMs === null) {
        ttftMs = Date.now() - attemptStart;
      }
      clearTimeout(stallTimer);
      stallTimer = setTimeout(
        () => abortWithReason(`Stream stalled for ${CHUNK_STALL_TIMEOUT_MS / 1000}s mid-response`),
        CHUNK_STALL_TIMEOUT_MS,
      );

      const piece = chunk.text ?? "";
      if (piece) {
        fullText += piece;
        if (fullText.length - lastRepetitionCheckLen >= 600) {
          lastRepetitionCheckLen = fullText.length;
          if (hasRunawayRepetition(fullText)) {
            abortWithReason("Detected runaway repetition loop in streamed JSON");
            throw new SyntaxError(
              `Model "${model}" entered a runaway repetition loop (${fullText.length} chars).`,
            );
          }
        }
      }
      const chunkFinish = chunk.candidates?.[0]?.finishReason;
      if (chunkFinish) finishReason = chunkFinish;
    }

    clearAllTimers();
    return { text: fullText, finishReason, ttftMs };
  } catch (err) {
    clearAllTimers();
    if (watchdogReason && !isClientCancelled(clientSignal)) {
      throw new DOMException(
        `Model "${model}" timed out: ${watchdogReason}`,
        "TimeoutError",
      );
    }
    throw err;
  }
}

export async function generateLessonFromSlides(
  slides: SlideInput[],
  mode: LearningMode,
  languagePref: LanguagePreference,
  options: GenerateLessonOptions = {},
): Promise<GenerateLessonResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new GeminiApiError(
      "GEMINI_API_KEY is not configured.",
      "MISSING_API_KEY",
      503,
      "Copy .env.local.example to .env.local, add your key from https://aistudio.google.com/apikey, then restart the server. You can still try Demo Mode.",
    );
  }

  const { previousContext, batchInfo, signal } = options;
  const configuredChain = buildConfiguredModelChain();
  const { activeChain: initialChain, skipped } = selectActiveModelChain(configuredChain);
  const totalTimeoutMs =
    mode === "deep_mastery" ? DEEP_MASTERY_TOTAL_TIMEOUT_MS : EXAM_FOCUS_TOTAL_TIMEOUT_MS;
  const pageList = slides.map((x) => x.page);
  const batchTag = batchInfo
    ? `batch ${batchInfo.batchIndex}/${batchInfo.totalBatches} (pages ${batchInfo.pageStart}-${batchInfo.pageEnd})`
    : `pages ${pageList[0]}-${pageList[pageList.length - 1]}`;
  const slidesWithText = slides.filter((sl) => Boolean(sl.extractedText?.trim())).length;

  const skippedNote =
    skipped.length > 0
      ? ` | skipped (cooldown): [${skipped.map((s) => `${s.model} (${s.reason} ${s.remainingSec}s)`).join(", ")}]`
      : "";
  console.info(
    `[Lectra AI] Generating ${batchTag} (${slides.length} slides, ${slidesWithText} with text, mode=${mode}) | chain: [${initialChain.join(" -> ")}]${skippedNote}`,
  );

  const ai = new GoogleGenAI({ apiKey });
  const parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] = [
    { text: buildUserPrompt(pageList, languagePref, batchInfo, previousContext) },
  ];
  for (const sl of slides) {
    const cleanText = sl.extractedText?.trim();
    parts.push({
      text: cleanText
        ? `Slide ${sl.page} (extracted text):\n${cleanText}`
        : `Slide ${sl.page} (image only):`,
    });
    parts.push({ inlineData: { mimeType: sl.mimeType || "image/jpeg", data: sl.base64 } });
  }
  const systemInstruction = buildSystemPrompt(mode, languagePref, batchInfo, previousContext);
  const responseSchema = getGeminiResponseSchema(mode);

  const attemptedModels: string[] = [];
  const retryableModels: string[] = []; // Fast models that failed with transient 503 (eligible for 1 quick Round 2 retry)
  let lastError: unknown;

  const tryModelOnce = async (
    model: string,
    roundLabel: string,
  ): Promise<GenerateLessonResult | null> => {
    if (isClientCancelled(signal)) {
      console.info(`[Lectra AI] Aborted by client before trying "${model}" (${batchTag}).`);
      throw new GeminiApiError("Generation was cancelled.", "CANCELLED", 499);
    }

    attemptedModels.push(model);
    const maxOutputTokens = getMaxOutputTokens(model, mode);
    let thinkingConfig = getMinimalThinkingConfig(model);
    let downgradedThinking = false;

    while (true) {
      const attemptStart = Date.now();
      try {
        console.info(
          `[Lectra AI] ${roundLabel} with ${model} (${batchTag}, thinking=${
            thinkingConfig?.thinkingLevel ?? thinkingConfig?.thinkingBudget ?? "default"
          }, ttft=${TTFT_TIMEOUT_MS / 1000}s, total=${totalTimeoutMs / 1000}s)`,
        );

        const { text, finishReason, ttftMs } = await streamGenerateJson(
          ai,
          model,
          parts,
          systemInstruction,
          responseSchema,
          maxOutputTokens,
          thinkingConfig,
          totalTimeoutMs,
          signal,
        );

        if (finishReason === "MAX_TOKENS") {
          throw new SyntaxError(`Model "${model}" output was truncated (finishReason=MAX_TOKENS).`);
        }

        if (!text) {
          throw new GeminiApiError(
            `Model "${model}" returned an empty response.`,
            "EMPTY_RESPONSE",
            502,
            "Try again.",
          );
        }

        const lesson = normalizeGeminiLesson(JSON.parse(text), mode);
        modelCooldownUntil.delete(model);
        const ttftLabel = ttftMs !== null ? `ttft=${(ttftMs / 1000).toFixed(1)}s, ` : "";
        console.info(
          `[Lectra AI] Completed in ${formatElapsed(attemptStart)} (${ttftLabel}chars=${text.length}) with ${model} (${batchTag} | modules=${lesson.modules.length} quizzes=${lesson.quizzes.length})`,
        );
        return { lesson, usedModel: model };
      } catch (err) {
        const elapsed = formatElapsed(attemptStart);
        lastError = err;

        if (isClientCancelled(signal)) {
          console.info(
            `[Lectra AI] Cancelled by client after ${elapsed} with ${model} (${batchTag}).`,
          );
          throw new GeminiApiError("Generation was cancelled.", "CANCELLED", 499);
        }

        // Auto-recover if a model rejects ThinkingLevel.MINIMAL -> retry immediately with LOW (or omit).
        if (!downgradedThinking && isThinkingConfigError(err)) {
          downgradedThinking = true;
          const nextThinking: ThinkingConfig | undefined =
            thinkingConfig?.thinkingLevel === ThinkingLevel.MINIMAL
              ? { thinkingLevel: ThinkingLevel.LOW }
              : undefined;
          thinkingOverrides.set(model, nextThinking ?? null);
          thinkingConfig = nextThinking;
          console.warn(
            `[Lectra AI] ${model} rejected thinkingConfig after ${elapsed}; caching override (${
              nextThinking?.thinkingLevel ?? "default"
            }) and retrying immediately.`,
          );
          continue;
        }

        if (isFatalAuthOrPayloadError(err)) {
          console.error(
            `[Lectra AI] Fatal error after ${elapsed} with ${model}: ${err instanceof Error ? err.message : String(err)}`,
          );
          throw mapError(err, attemptedModels);
        }

        if (isQuotaError(err)) {
          markCooldown(model, QUOTA_COOLDOWN_MS, "quota");
          console.warn(
            `[Lectra AI] HTTP 429 / quota exceeded on ${model} after ${elapsed} (${batchTag}). Cooling down for ${QUOTA_COOLDOWN_MS / 60000}m.`,
          );
          return null;
        }

        if (isModelNotFoundError(err)) {
          markCooldown(model, QUOTA_COOLDOWN_MS, "quota");
          console.warn(`[Lectra AI] Model ${model} returned 404 after ${elapsed}.`);
          return null;
        }

        if (err instanceof DOMException && err.name === "TimeoutError") {
          markCooldown(model, STALL_TIMEOUT_COOLDOWN_MS, "stall");
          console.warn(
            `[Lectra AI] ${err.message} after ${elapsed} (${batchTag}). Cooling down for ${STALL_TIMEOUT_COOLDOWN_MS / 1000}s and failing over...`,
          );
          return null;
        }

        if (isTransientServerError(err)) {
          markCooldown(model, SPIKE_503_COOLDOWN_MS, "503");
          if (!retryableModels.includes(model)) retryableModels.push(model);
          console.warn(
            `[Lectra AI] Transient 5xx/network error after ${elapsed} with ${model} (${batchTag}): ${
              err instanceof Error ? err.message.slice(0, 150) : String(err)
            }. Failing over immediately...`,
          );
          return null;
        }

        console.warn(
          `[Lectra AI] Failed after ${elapsed} with ${model} (${batchTag}): ${
            err instanceof Error ? err.message.slice(0, 200) : String(err)
          }. Failing over...`,
        );
        return null;
      }
    }
  };

  // Round 1: Walk active healthy models once each (fast models answer in ~5–12s; hung models abort in 14s).
  for (const model of initialChain) {
    const result = await tryModelOnce(model, "Round 1");
    if (result) return result;
  }

  // Round 2: If fast models only failed from a brief 503 spike, wait 2s and give up to 2 of them one clean retry.
  const round2Targets = retryableModels.slice(0, 2);
  if (round2Targets.length > 0 && !isClientCancelled(signal)) {
    const backoffMs = 2000 + Math.floor(Math.random() * 800);
    console.info(
      `[Lectra AI] Retrying ${round2Targets.join(" -> ")} after ${backoffMs}ms 503 recovery backoff (${batchTag})...`,
    );
    try {
      await sleep(backoffMs, signal);
    } catch {
      throw new GeminiApiError("Generation was cancelled.", "CANCELLED", 499);
    }
    for (const model of round2Targets) {
      const result = await tryModelOnce(model, "Round 2");
      if (result) return result;
    }
  }

  console.warn(
    `[Lectra AI] All active models failed for ${batchTag}: [${Array.from(new Set(attemptedModels)).join(" -> ")}]`,
  );
  throw mapError(lastError, attemptedModels);
}
