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
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
];
const MAX_ATTEMPTS_PER_MODEL = 2; // Max 2 attempts total on 503/timeout (1 initial + 1 retry)
const ATTEMPT_TIMEOUT_MS = 45_000;
const QUOTA_COOLDOWN_MS = 5 * 60 * 1000; // Skip 429-exhausted models for 5 minutes across batches

// Persist cooldown map across Next.js dev route reloads inside the same server process.
const globalCooldownStore = globalThis as typeof globalThis & {
  __lectraModelCooldownUntil?: Map<string, number>;
};
const modelCooldownUntil = (globalCooldownStore.__lectraModelCooldownUntil ??= new Map<
  string,
  number
>());

function markQuotaCooldown(model: string): void {
  modelCooldownUntil.set(model, Date.now() + QUOTA_COOLDOWN_MS);
}

function getCooldownRemainingSec(model: string): number {
  const until = modelCooldownUntil.get(model);
  if (!until) return 0;
  const remainingMs = until - Date.now();
  if (remainingMs <= 0) {
    modelCooldownUntil.delete(model);
    return 0;
  }
  return Math.ceil(remainingMs / 1000);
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
 * Filters out models currently in 429 quota cooldown so subsequent batches jump straight
 * to healthy models. If every model is cooling down, falls back to the model whose
 * cooldown expires soonest so the caller still gets one clean probe.
 */
function selectActiveModelChain(configuredChain: string[]): {
  activeChain: string[];
  skipped: { model: string; remainingSec: number }[];
} {
  const available: string[] = [];
  const skipped: { model: string; remainingSec: number }[] = [];

  for (const model of configuredChain) {
    const remainingSec = getCooldownRemainingSec(model);
    if (remainingSec > 0) {
      skipped.push({ model, remainingSec });
    } else {
      available.push(model);
    }
  }

  if (available.length > 0) {
    return { activeChain: available, skipped };
  }

  // Every configured model is cooling down — probe the one closest to recovery.
  const sortedByExpiry = [...skipped].sort((a, b) => a.remainingSec - b.remainingSec);
  return {
    activeChain: [sortedByExpiry[0].model],
    skipped: sortedByExpiry.slice(1),
  };
}

/**
 * Allocate 20480 output tokens on Gemini 2.5/3 models so rich `deep_mastery` JSON
 * (detailedExplanation, workedExample, commonPitfalls) has generous headroom without
 * hitting MAX_TOKENS; omit on older models so we never exceed their cap.
 */
function getMaxOutputTokens(model: string): number | undefined {
  const normalized = model.toLowerCase();
  if (normalized.includes("2.5") || normalized.includes("3.") || normalized.includes("3-")) {
    return 20480;
  }
  return undefined;
}

/**
 * Use the lowest supported thinking level for both modes so slide explanation & JSON
 * formatting return quickly:
 * - Gemini 3 Flash/Lite: `ThinkingLevel.MINIMAL`
 * - Gemini 3 Pro: `ThinkingLevel.LOW`
 * - Gemini 2.5 Flash/Lite: `thinkingBudget: 0` (disabled)
 * - Gemini 2.5 Pro (minimum allowed budget is 128): `thinkingBudget: 128`
 * - Older non-thinking models: omitted (setting thinkingConfig causes HTTP 400).
 */
function getMinimalThinkingConfig(model: string): ThinkingConfig | undefined {
  const normalized = model.toLowerCase();
  if (normalized.includes("gemini-3")) {
    return {
      thinkingLevel: normalized.includes("flash") ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
    };
  }
  if (normalized.includes("gemini-2.5")) {
    return {
      thinkingBudget: normalized.includes("pro") ? 128 : 0,
    };
  }
  return undefined;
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

function isAttemptTimeout(err: unknown, timeoutSignal: AbortSignal): boolean {
  if (timeoutSignal.aborted) return true;
  if (err instanceof DOMException && err.name === "TimeoutError") return true;
  if (err instanceof Error && err.name === "TimeoutError") return true;
  return false;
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
    text.includes("is not supported for generatecontent")
  );
}

/** 429 / Quota exhaustion: never retry the same model — immediately cool down & fail over. */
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

/** Transient 5xx/network hiccups eligible for 1 quick retry (max 2 total attempts per model). */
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
    text.includes("timeout") ||
    text.includes("timed out") ||
    text.includes("socket hang up")
  );
}

function retryDelayMs(): number {
  return 1500 + Math.floor(Math.random() * 500);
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
  const chainNote =
    attemptedModels.length > 1 ? ` Tried models: ${attemptedModels.join(" → ")}.` : "";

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
      `Wait a minute and retry, or add backup models to GEMINI_FALLBACK_MODELS.${chainNote}`,
    );
  }
  if (status === 503 || text.includes("unavailable") || text.includes("overloaded")) {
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
      `Try again or add a faster fallback model (e.g. gemini-2.5-flash) to GEMINI_FALLBACK_MODELS.${chainNote}`,
    );
  }
  if (isModelNotFoundError(err)) {
    return new GeminiApiError(
      "None of the configured Gemini models were found.",
      "MODEL_NOT_FOUND",
      404,
      `Check GEMINI_MODEL and GEMINI_FALLBACK_MODELS in .env.local.${chainNote}`,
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
  const { activeChain: modelChain, skipped } = selectActiveModelChain(configuredChain);
  const pageList = slides.map((x) => x.page);
  const batchTag = batchInfo
    ? `batch ${batchInfo.batchIndex}/${batchInfo.totalBatches} (pages ${batchInfo.pageStart}-${batchInfo.pageEnd})`
    : `pages ${pageList[0]}-${pageList[pageList.length - 1]}`;
  const slidesWithText = slides.filter((sl) => Boolean(sl.extractedText?.trim())).length;

  const skippedNote =
    skipped.length > 0
      ? ` | skipped (429 cooldown): [${skipped.map((s) => `${s.model} (${s.remainingSec}s)`).join(", ")}]`
      : "";
  console.info(
    `[Lectra AI] Generating ${batchTag} (${slides.length} slides, ${slidesWithText} with text, mode=${mode}) | chain: [${modelChain.join(" -> ")}]${skippedNote}`,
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
  let lastError: unknown;

  for (let mIdx = 0; mIdx < modelChain.length; mIdx++) {
    const model = modelChain[mIdx];
    const hasNextModel = mIdx < modelChain.length - 1;
    attemptedModels.push(model);

    const maxOutputTokens = getMaxOutputTokens(model);
    const thinkingConfig = getMinimalThinkingConfig(model);

    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt++) {
      if (isClientCancelled(signal)) {
        console.info(`[Lectra AI] Aborted by client before trying "${model}" (${batchTag}).`);
        throw new GeminiApiError("Generation was cancelled.", "CANCELLED", 499);
      }

      const attemptStart = Date.now();
      const timeoutSignal = AbortSignal.timeout(ATTEMPT_TIMEOUT_MS);
      const attemptSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

      try {
        console.info(
          `[Lectra AI] Attempt ${attempt}/${MAX_ATTEMPTS_PER_MODEL} with ${model} (${batchTag}, timeout=${ATTEMPT_TIMEOUT_MS / 1000}s)`,
        );

        const response = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts }],
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema,
            temperature: 0.35,
            ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
            ...(thinkingConfig !== undefined ? { thinkingConfig } : {}),
            abortSignal: attemptSignal,
          },
        });

        const finishReason = response.candidates?.[0]?.finishReason;
        if (finishReason === "MAX_TOKENS") {
          throw new SyntaxError(`Model "${model}" output was truncated (finishReason=MAX_TOKENS).`);
        }

        const text = response.text;
        if (!text) {
          throw new GeminiApiError(
            `Model "${model}" returned an empty response.`,
            "EMPTY_RESPONSE",
            502,
            "Try again.",
          );
        }

        const lesson = normalizeGeminiLesson(JSON.parse(text), mode);
        // Clear any stale cooldown if a probe succeeded.
        modelCooldownUntil.delete(model);
        console.info(
          `[Lectra AI] Completed in ${formatElapsed(attemptStart)} with ${model} (${batchTag} | modules=${lesson.modules.length} quizzes=${lesson.quizzes.length})`,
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

        if (isFatalAuthOrPayloadError(err)) {
          console.error(
            `[Lectra AI] Fatal error after ${elapsed} with ${model}: ${err instanceof Error ? err.message : String(err)}`,
          );
          throw mapError(err, attemptedModels);
        }

        // Fast-fail on 429 quota exhaustion: mark 5m cooldown and immediately try next model.
        if (isQuotaError(err)) {
          markQuotaCooldown(model);
          console.warn(
            `[Lectra AI] HTTP 429 / quota exceeded on ${model} after ${elapsed} (${batchTag}). Cooling down for ${QUOTA_COOLDOWN_MS / 60000}m.${
              hasNextModel ? " Falling back immediately to next model..." : " No fallback models left."
            }`,
          );
          break;
        }

        if (isModelNotFoundError(err)) {
          console.warn(
            `[Lectra AI] Model ${model} returned 404 after ${elapsed}.${
              hasNextModel ? " Falling back immediately to next model." : " No fallback models left."
            }`,
          );
          break;
        }

        if (isAttemptTimeout(err, timeoutSignal)) {
          lastError = new DOMException(
            `Model "${model}" timed out after ${elapsed}.`,
            "TimeoutError",
          );
          if (hasNextModel) {
            console.warn(
              `[Lectra AI] Timed out after ${elapsed} with ${model} (${batchTag}). Failing over to next model...`,
            );
            break;
          }
          if (attempt < MAX_ATTEMPTS_PER_MODEL) {
            const delay = retryDelayMs();
            console.warn(
              `[Lectra AI] Timed out after ${elapsed} with last model ${model} (attempt ${attempt}/${MAX_ATTEMPTS_PER_MODEL}). Retrying in ${delay}ms...`,
            );
            try {
              await sleep(delay, signal);
            } catch {
              throw new GeminiApiError("Generation was cancelled.", "CANCELLED", 499);
            }
            continue;
          }
          break;
        }

        // 503 / 500 / network error: retry at most once (max 2 total attempts per model).
        const transient = isTransientServerError(err);
        if (transient && attempt < MAX_ATTEMPTS_PER_MODEL) {
          const delay = retryDelayMs();
          console.warn(
            `[Lectra AI] Transient error after ${elapsed} with ${model} (attempt ${attempt}/${MAX_ATTEMPTS_PER_MODEL}): ${
              err instanceof Error ? err.message.slice(0, 160) : String(err)
            }. Retrying in ${delay}ms...`,
          );
          try {
            await sleep(delay, signal);
          } catch {
            throw new GeminiApiError("Generation was cancelled.", "CANCELLED", 499);
          }
          continue;
        }

        console.warn(
          `[Lectra AI] Failed after ${elapsed} with ${model} (attempt ${attempt}/${MAX_ATTEMPTS_PER_MODEL}): ${
            err instanceof Error ? err.message.slice(0, 200) : String(err)
          }.${hasNextModel ? " Falling back to next model..." : " Exhausted model chain."}`,
        );
        break;
      }
    }
  }

  console.warn(
    `[Lectra AI] All active models failed for ${batchTag}: [${attemptedModels.join(" -> ")}]`,
  );
  throw mapError(lastError, attemptedModels);
}
