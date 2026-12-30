import { GoogleGenAI, ThinkingLevel, Type, type ThinkingConfig } from "@google/genai";
import type {
  BatchExecutionTelemetry,
  BatchInfo,
  BatchPreviousContext,
  LanguagePreference,
  LearningMode,
  LessonPlan,
  OutlineExecutionTelemetry,
  PlannedBatchSpec,
  SemanticOutlineResponse,
  SlideOutlineInput,
  SlideVisionTelemetry,
} from "@/types/lesson";
import { validateAndHealLesson } from "@/lib/validation/lessonValidator";
import { buildSystemPrompt, buildUserPrompt, type OutlinePromptContext } from "./prompt";
import { getGeminiResponseSchema, normalizeGeminiLessonWithStats } from "./schema";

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
  hasVisuals?: boolean;
  imageBase64?: string;
  base64?: string;
  mimeType?: string;
  extractedText?: string;
}

export interface GenerateLessonOptions {
  previousContext?: BatchPreviousContext;
  batchInfo?: BatchInfo;
  courseOutline?: string;
  globalTitle?: string;
  topicFocus?: string;
  allBatchTopics?: string[];
  telemetry?: SlideVisionTelemetry;
  signal?: AbortSignal;
  apiKeyOverride?: string;
}

function resolveGeminiApiKey(apiKeyOverride?: string): { apiKey: string; isByok: boolean } {
  const custom = apiKeyOverride?.trim();
  if (custom) {
    return { apiKey: custom, isByok: true };
  }
  const serverKey = process.env.GEMINI_API_KEY?.trim();
  if (!serverKey || serverKey === "your_gemini_api_key_here") {
    throw new GeminiApiError(
      "GEMINI_API_KEY is not configured.",
      "MISSING_API_KEY",
      503,
      "Add your own Gemini API key via the 'API Key' button in the top bar (or configure GEMINI_API_KEY in .env.local), or explore the instant 0ms Sample Lesson.",
    );
  }
  return { apiKey: serverKey, isByok: false };
}

/** Scrubs API keys or Google API key patterns before any string is logged or returned. */
function redactSecrets(text: string, secret?: string): string {
  let clean = text;
  if (secret && secret.length >= 8) {
    clean = clean.split(secret).join("[REDACTED_KEY]");
  }
  return clean.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]");
}

export interface GenerateLessonResult {
  lesson: LessonPlan;
  usedModel: string;
  telemetry: SlideVisionTelemetry;
  batchTelemetry: BatchExecutionTelemetry;
}

export const USD_TO_THB = 34.5;

export function estimateGeminiCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const m = model.toLowerCase();
  let inputPerMillion = 0.3;
  let outputPerMillion = 2.5;
  if (m.includes("flash-lite") || m.includes("lite")) {
    inputPerMillion = 0.1;
    outputPerMillion = 0.4;
  } else if (m.includes("pro")) {
    inputPerMillion = 1.25;
    outputPerMillion = 10.0;
  }
  return (inputTokens * inputPerMillion + outputTokens * outputPerMillion) / 1_000_000;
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

function mapError(
  err: unknown,
  attemptedModels: string[],
  options?: { isByok?: boolean; secret?: string },
): GeminiApiError {
  if (err instanceof GeminiApiError) return err;
  const raw = redactSecrets(err instanceof Error ? err.message : String(err), options?.secret);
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
      options?.isByok
        ? "Gemini rejected your custom API key."
        : "Gemini rejected the server API key.",
      "INVALID_API_KEY",
      401,
      options?.isByok
        ? "Your custom Gemini API key was rejected. Click 'API Key' in the top bar to update or remove it."
        : "Check GEMINI_API_KEY in .env.local or add your own key via the 'API Key' button in the top bar.",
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
  promptTokens?: number;
  outputTokens?: number;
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
    let promptTokens: number | undefined;
    let outputTokens: number | undefined;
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

      const usage = chunk.usageMetadata;
      if (usage) {
        if (typeof usage.promptTokenCount === "number") promptTokens = usage.promptTokenCount;
        const cand = typeof usage.candidatesTokenCount === "number" ? usage.candidatesTokenCount : 0;
        const thoughts = typeof usage.thoughtsTokenCount === "number" ? usage.thoughtsTokenCount : 0;
        if (cand > 0 || thoughts > 0) outputTokens = cand + thoughts;
      }
    }

    clearAllTimers();
    return { text: fullText, finishReason, ttftMs, promptTokens, outputTokens };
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
  const { apiKey, isByok } = resolveGeminiApiKey(options.apiKeyOverride);

  const {
    previousContext,
    batchInfo,
    courseOutline,
    globalTitle,
    topicFocus,
    allBatchTopics,
    telemetry,
    signal,
  } = options;
  const configuredChain = buildConfiguredModelChain();
  const { activeChain: initialChain, skipped } = isByok
    ? { activeChain: configuredChain, skipped: [] }
    : selectActiveModelChain(configuredChain);
  const totalTimeoutMs =
    mode === "deep_mastery" ? DEEP_MASTERY_TOTAL_TIMEOUT_MS : EXAM_FOCUS_TOTAL_TIMEOUT_MS;
  const pageList = slides.map((x) => x.page);
  const batchTag = batchInfo
    ? `batch ${batchInfo.batchIndex}/${batchInfo.totalBatches} (pages ${batchInfo.pageStart}-${batchInfo.pageEnd})`
    : `pages ${pageList[0]}-${pageList[pageList.length - 1]}`;
  const visionSlidesCount =
    telemetry?.visionSlidesCount ?? slides.filter((sl) => Boolean(sl.imageBase64 || sl.base64)).length;
  const textOnlySlidesCount =
    telemetry?.textOnlySlidesCount ?? slides.length - visionSlidesCount;
  const resolvedTelemetry: SlideVisionTelemetry = { visionSlidesCount, textOnlySlidesCount };

  const outlineContext: OutlinePromptContext | undefined =
    courseOutline || globalTitle || topicFocus || batchInfo?.topicFocus || allBatchTopics?.length
      ? {
          globalTitle,
          courseOutline,
          topicFocus: topicFocus ?? batchInfo?.topicFocus,
          allBatchTopics,
        }
      : undefined;

  const skippedNote =
    skipped.length > 0
      ? ` | skipped (cooldown): [${skipped.map((s) => `${s.model} (${s.reason} ${s.remainingSec}s)`).join(", ")}]`
      : "";
  const focusNote = outlineContext?.topicFocus
    ? ` | focus="${outlineContext.topicFocus.slice(0, 60)}"`
    : "";
  console.info(
    `[Lectra AI] Generating ${batchTag} (${slides.length} slides: ${visionSlidesCount} vision, ${textOnlySlidesCount} text-only, mode=${mode})${focusNote} | chain: [${initialChain.join(" -> ")}]${skippedNote}`,
  );

  const ai = new GoogleGenAI({ apiKey });
  const parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] = [
    { text: buildUserPrompt(pageList, languagePref, batchInfo, previousContext, outlineContext) },
  ];
  for (const sl of slides) {
    const cleanText = sl.extractedText?.trim();
    const imgData = sl.imageBase64 ?? sl.base64;
    if (imgData) {
      parts.push({
        text: cleanText
          ? `Slide ${sl.page} (extracted text + visual image attached):\n${cleanText}`
          : `Slide ${sl.page} (visual/scanned slide — inspect image):`,
      });
      parts.push({ inlineData: { mimeType: sl.mimeType || "image/jpeg", data: imgData } });
    } else {
      parts.push({
        text: `Slide ${sl.page} (text-only slide — full content):\n${cleanText || "(empty slide)"}`,
      });
    }
  }
  const systemInstruction = buildSystemPrompt(
    mode,
    languagePref,
    batchInfo,
    previousContext,
    outlineContext,
  );
  const responseSchema = getGeminiResponseSchema(mode);

  const pipelineCallStart = Date.now();
  const attemptedModels: string[] = [];
  const retryableModels: string[] = []; // Fast models that failed with transient 503 (eligible for 1 quick Round 2 retry)
  let fallbackCount = 0;
  let retryCount = 0;
  let lastError: unknown;

  const promptChars =
    systemInstruction.length +
    parts.reduce((acc, p) => acc + ("text" in p ? p.text.length : 0), 0);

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

        const { text, finishReason, ttftMs, promptTokens, outputTokens } = await streamGenerateJson(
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

        const { lesson: rawLesson, healedCount: schemaHealed } = normalizeGeminiLessonWithStats(
          JSON.parse(text),
          mode,
        );
        const { lesson, healedIssuesCount: validatorHealed } = validateAndHealLesson(rawLesson);
        const healedIssuesCount = schemaHealed + validatorHealed;
        modelCooldownUntil.delete(model);

        const tokensEstimated = promptTokens === undefined || outputTokens === undefined;
        const resolvedInputTokens =
          promptTokens ?? Math.ceil(promptChars / 3.6) + visionSlidesCount * 258;
        const resolvedOutputTokens = outputTokens ?? Math.ceil(text.length / 3.2);
        const estimatedCostUsd = estimateGeminiCostUsd(
          model,
          resolvedInputTokens,
          resolvedOutputTokens,
        );
        const latencyMs = Date.now() - pipelineCallStart;

        const ttftLabel = ttftMs !== null ? `ttft=${(ttftMs / 1000).toFixed(1)}s, ` : "";
        const healLabel = healedIssuesCount > 0 ? ` | healed=${healedIssuesCount}` : "";
        console.info(
          `[Lectra AI] Completed in ${formatElapsed(attemptStart)} (${ttftLabel}chars=${text.length}, tokens=${resolvedInputTokens}/${resolvedOutputTokens}) with ${model} (${batchTag} | modules=${lesson.modules.length} quizzes=${lesson.quizzes.length}${healLabel})`,
        );
        return {
          lesson,
          usedModel: model,
          telemetry: resolvedTelemetry,
          batchTelemetry: {
            usedModel: model,
            latencyMs,
            fallbackCount,
            retryCount,
            healedIssuesCount,
            visionSlidesCount,
            textOnlySlidesCount,
            inputTokens: resolvedInputTokens,
            outputTokens: resolvedOutputTokens,
            tokensEstimated,
            estimatedCostUsd,
          },
        };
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
            `[Lectra AI] Fatal error after ${elapsed} with ${model}: ${redactSecrets(
              err instanceof Error ? err.message : String(err),
              apiKey,
            )}`,
          );
          throw mapError(err, attemptedModels, { isByok, secret: apiKey });
        }

        if (isQuotaError(err)) {
          if (!isByok) {
            markCooldown(model, QUOTA_COOLDOWN_MS, "quota");
          }
          console.warn(
            `[Lectra AI] HTTP 429 / quota exceeded on ${model} after ${elapsed} (${batchTag}).${
              isByok ? " (BYOK)" : ` Cooling down for ${QUOTA_COOLDOWN_MS / 60000}m.`
            }`,
          );
          return null;
        }

        if (isModelNotFoundError(err)) {
          if (!isByok) {
            markCooldown(model, QUOTA_COOLDOWN_MS, "quota");
          }
          console.warn(`[Lectra AI] Model ${model} returned 404 after ${elapsed}.`);
          return null;
        }

        if (err instanceof DOMException && err.name === "TimeoutError") {
          markCooldown(model, STALL_TIMEOUT_COOLDOWN_MS, "stall");
          console.warn(
            `[Lectra AI] ${redactSecrets(err.message, apiKey)} after ${elapsed} (${batchTag}). Cooling down for ${STALL_TIMEOUT_COOLDOWN_MS / 1000}s and failing over...`,
          );
          return null;
        }

        if (isTransientServerError(err)) {
          markCooldown(model, SPIKE_503_COOLDOWN_MS, "503");
          if (!retryableModels.includes(model)) retryableModels.push(model);
          console.warn(
            `[Lectra AI] Transient 5xx/network error after ${elapsed} with ${model} (${batchTag}): ${redactSecrets(
              err instanceof Error ? err.message.slice(0, 150) : String(err),
              apiKey,
            )}. Failing over immediately...`,
          );
          return null;
        }

        console.warn(
          `[Lectra AI] Failed after ${elapsed} with ${model} (${batchTag}): ${redactSecrets(
            err instanceof Error ? err.message.slice(0, 200) : String(err),
            apiKey,
          )}. Failing over...`,
        );
        return null;
      }
    }
  };

  // Round 1: Walk active healthy models once each (fast models answer in ~5–12s; hung models abort in 16s).
  for (let i = 0; i < initialChain.length; i++) {
    const model = initialChain[i];
    const result = await tryModelOnce(model, "Round 1");
    if (result) return result;
    if (i < initialChain.length - 1) {
      fallbackCount += 1;
    }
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
      retryCount += 1;
      const result = await tryModelOnce(model, "Round 2");
      if (result) return result;
    }
  }

  console.warn(
    `[Lectra AI] All active models failed for ${batchTag}: [${Array.from(new Set(attemptedModels)).join(" -> ")}]`,
  );
  throw mapError(lastError, attemptedModels, { isByok, secret: apiKey });
}

// ============================================================================
// Pass 0: Semantic Outline Planner & Contiguous Batch Validator
// ============================================================================

const OUTLINE_TOTAL_BUDGET_MS = 8_000;
const OUTLINE_PER_ATTEMPT_MS = 5_500;

/**
 * Validates and repairs LLM-proposed semantic batches so they ALWAYS cover
 * [startPage..endPage] contiguously with zero gaps or overlaps:
 * - If total slides <= 4: single batch [startPage..endPage].
 * - Batch 1: strictly 2–4 slides (fast Time-to-First-Lesson).
 * - Batch 2+: 4–7 slides aligned to proposed topic boundaries.
 * - Tail Merge: if the final batch has 1–2 slides, merge it into the preceding batch.
 */
export function normalizeSemanticBatches(
  rawBatches: Partial<PlannedBatchSpec>[] | undefined,
  startPage: number,
  endPage: number,
): PlannedBatchSpec[] {
  const totalSlides = endPage - startPage + 1;
  if (totalSlides <= 0) return [];

  const sortedRaw = (Array.isArray(rawBatches) ? rawBatches : [])
    .filter(
      (b): b is Partial<PlannedBatchSpec> =>
        Boolean(b && typeof b === "object"),
    )
    .map((b) => ({
      startSlide:
        typeof b.startSlide === "number" && Number.isFinite(b.startSlide)
          ? Math.round(b.startSlide)
          : startPage,
      endSlide:
        typeof b.endSlide === "number" && Number.isFinite(b.endSlide)
          ? Math.round(b.endSlide)
          : startPage,
      topicFocus: typeof b.topicFocus === "string" ? b.topicFocus.trim() : "",
    }))
    .sort((a, b) => a.startSlide - b.startSlide);

  if (totalSlides <= 4) {
    const combinedFocus =
      sortedRaw
        .map((b) => b.topicFocus)
        .filter(Boolean)
        .slice(0, 2)
        .join(" · ") || "Core lecture concepts";
    return [{ startSlide: startPage, endSlide: endPage, topicFocus: combinedFocus }];
  }

  const pickRawForCursor = (cursor: number) =>
    sortedRaw.find((b) => b.startSlide <= cursor && b.endSlide >= cursor) ??
    sortedRaw.find((b) => b.startSlide >= cursor);

  const result: PlannedBatchSpec[] = [];

  // Batch 1: strictly 2–4 slides for fast Time-to-First-Lesson.
  const rawFirst = pickRawForCursor(startPage);
  const proposedFirstEnd = rawFirst?.endSlide ?? startPage + 2;
  const firstMinEnd = Math.min(startPage + 1, endPage); // 2 slides
  const firstMaxEnd = Math.min(startPage + 3, endPage); // 4 slides
  const firstEnd = Math.max(firstMinEnd, Math.min(proposedFirstEnd, firstMaxEnd));
  result.push({
    startSlide: startPage,
    endSlide: firstEnd,
    topicFocus: rawFirst?.topicFocus || "Introduction & foundational concepts",
  });

  // Batch 2+: contiguous 4–7 slide semantic chunks.
  let cursor = firstEnd + 1;
  while (cursor <= endPage) {
    const remaining = endPage - cursor + 1;
    const raw = pickRawForCursor(cursor);
    const defaultEnd = Math.min(cursor + 5, endPage); // 6 slides default
    const proposedEnd =
      raw && raw.endSlide >= cursor ? raw.endSlide : defaultEnd;

    let batchEnd: number;
    if (remaining <= 7) {
      batchEnd = endPage;
    } else {
      const minEnd = Math.min(cursor + 3, endPage); // 4 slides
      const maxEnd = Math.min(cursor + 6, endPage); // 7 slides
      batchEnd = Math.max(minEnd, Math.min(proposedEnd, maxEnd));
    }

    result.push({
      startSlide: cursor,
      endSlide: batchEnd,
      topicFocus: raw?.topicFocus || `Lecture slides ${cursor}–${batchEnd}`,
    });
    cursor = batchEnd + 1;
  }

  // Tail Merge: if final batch has 1–2 slides, merge into preceding batch.
  if (result.length >= 2) {
    const last = result[result.length - 1];
    const leftover = last.endSlide - last.startSlide + 1;
    if (leftover <= 2) {
      const prev = result[result.length - 2];
      prev.endSlide = last.endSlide;
      if (last.topicFocus && last.topicFocus !== prev.topicFocus) {
        prev.topicFocus = `${prev.topicFocus}; ${last.topicFocus}`.slice(0, 260);
      }
      result.pop();
    }
  }

  return result;
}

const outlineResponseSchema = {
  type: Type.OBJECT,
  properties: {
    globalTitle: { type: Type.STRING },
    courseOutline: {
      type: Type.STRING,
      description:
        "Concise 2-4 sentence summary of the entire deck's arc, key terminology, and variable/concept names",
    },
    batches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          startSlide: { type: Type.INTEGER },
          endSlide: { type: Type.INTEGER },
          topicFocus: {
            type: Type.STRING,
            description: "Concise 1-sentence semantic topic & key terms covered in this batch",
          },
        },
        required: ["startSlide", "endSlide", "topicFocus"],
      },
    },
  },
  required: ["globalTitle", "courseOutline", "batches"],
};

/**
 * Lightweight text-only Pass 0 outline planner (~8s hard budget).
 * Uses the fastest active model in the fallback chain; callers gracefully fall back
 * to deterministic fixed-size batching on any timeout or error.
 */
export async function planSemanticOutline(
  slides: SlideOutlineInput[],
  startPage: number,
  endPage: number,
  languagePref: LanguagePreference,
  signal?: AbortSignal,
  apiKeyOverride?: string,
): Promise<SemanticOutlineResponse & { usedModel: string }> {
  const { apiKey, isByok } = resolveGeminiApiKey(apiKeyOverride);

  const configuredChain = buildConfiguredModelChain();
  const { activeChain } = isByok
    ? { activeChain: configuredChain }
    : selectActiveModelChain(configuredChain);
  const candidates = activeChain.slice(0, 2);
  const ai = new GoogleGenAI({ apiKey });

  const langHint =
    languagePref === "th_en"
      ? "Write globalTitle, courseOutline, and each topicFocus in clear Thai with English technical terms."
      : "Match the primary language of the slides (Thai + English technical terms if mixed).";

  const slideDigest = slides
    .map(
      (s) =>
        `Slide ${s.page} [${s.hasVisuals ? "visual" : "text"}]: ${s.snippet.slice(0, 250) || "(visual slide)"}`,
    )
    .join("\n");

  const prompt = `You are planning semantic study batches for a lecture slide deck covering slides ${startPage} to ${endPage} (${slides.length} slides total).

${langHint}

RULES:
1. globalTitle: Clear, concise title for the entire lecture deck.
2. courseOutline: 2–4 sentences summarizing the full deck's narrative flow, key terminology, and main symbols/concepts so all batches stay consistent.
3. batches: Partition EVERY slide from ${startPage} to ${endPage} contiguously (no gaps, no overlaps) along natural semantic topic transitions:
   - Batch 1 MUST be small: 2–4 slides (fast start covering the opening/foundational topic).
   - Batch 2+ MUST be 4–7 slides each, grouping closely related slides on the same algorithm, concept, or subtopic together.
   - Never leave a tiny 1–2 slide final batch; merge 1–2 leftover slides into the final batch.
   - Each batch's topicFocus should state the exact subtopics/terms in that slide range in 1 concise sentence.

SLIDE SUMMARIES:
${slideDigest}`;

  const outlineStart = Date.now();
  const deadline = outlineStart + OUTLINE_TOTAL_BUDGET_MS;
  let outlineFallbackCount = 0;
  let lastError: unknown;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    if (isClientCancelled(signal)) {
      throw new GeminiApiError("Outline planning cancelled.", "CANCELLED", 499);
    }
    const remainingMs = deadline - Date.now();
    if (remainingMs < 1500) break;

    const attemptStart = Date.now();
    const attemptBudget = Math.min(OUTLINE_PER_ATTEMPT_MS, remainingMs);
    const timeoutSignal = AbortSignal.timeout(attemptBudget);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
    const thinkingConfig = getMinimalThinkingConfig(model);

    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          responseMimeType: "application/json",
          responseSchema: outlineResponseSchema,
          temperature: 0.2,
          maxOutputTokens: 2048,
          ...(thinkingConfig !== undefined ? { thinkingConfig } : {}),
          abortSignal: combinedSignal,
        },
      });

      const rawText = response.text;
      if (!rawText) throw new Error(`Empty outline response from ${model}`);
      const parsed = JSON.parse(rawText) as Partial<SemanticOutlineResponse>;
      const normalizedBatches = normalizeSemanticBatches(parsed.batches, startPage, endPage);

      const globalTitle =
        typeof parsed.globalTitle === "string" && parsed.globalTitle.trim()
          ? parsed.globalTitle.trim()
          : "Lecture Lesson";
      const courseOutline =
        typeof parsed.courseOutline === "string" ? parsed.courseOutline.trim() : "";

      const usage = response.usageMetadata;
      const inputTokens =
        typeof usage?.promptTokenCount === "number"
          ? usage.promptTokenCount
          : Math.ceil(prompt.length / 3.6);
      const outputTokens =
        typeof usage?.candidatesTokenCount === "number"
          ? usage.candidatesTokenCount + (usage.thoughtsTokenCount ?? 0)
          : Math.ceil(rawText.length / 3.2);
      const outlineTelemetry: OutlineExecutionTelemetry = {
        usedModel: model,
        latencyMs: Date.now() - outlineStart,
        fallbackCount: outlineFallbackCount,
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateGeminiCostUsd(model, inputTokens, outputTokens),
      };

      modelCooldownUntil.delete(model);
      console.info(
        `[Lectra AI] Pass 0 Semantic Outline completed in ${formatElapsed(attemptStart)} with ${model} (${normalizedBatches.length} batches: ${normalizedBatches.map((b) => `${b.startSlide}-${b.endSlide}`).join(", ")})`,
      );

      return {
        globalTitle,
        courseOutline,
        batches: normalizedBatches,
        usedModel: model,
        outlineTelemetry,
      };
    } catch (err) {
      lastError = err;
      if (i < candidates.length - 1) outlineFallbackCount += 1;
      const elapsed = formatElapsed(attemptStart);
      if (isClientCancelled(signal)) {
        throw new GeminiApiError("Outline planning cancelled.", "CANCELLED", 499);
      }
      if (isFatalAuthOrPayloadError(err)) {
        throw mapError(err, candidates, { isByok, secret: apiKey });
      }
      if (isQuotaError(err)) {
        if (!isByok) markCooldown(model, QUOTA_COOLDOWN_MS, "quota");
      } else if (isTransientServerError(err)) {
        markCooldown(model, SPIKE_503_COOLDOWN_MS, "503");
      }
      console.warn(
        `[Lectra AI] Pass 0 Semantic Outline failed on ${model} after ${elapsed}: ${redactSecrets(
          err instanceof Error ? err.message.slice(0, 140) : String(err),
          apiKey,
        )}`,
      );
    }
  }

  throw mapError(lastError ?? new DOMException("Outline timeout", "TimeoutError"), candidates, {
    isByok,
    secret: apiKey,
  });
}

// ============================================================================
// Highlight-to-Ask: Streaming Micro-Tutor grounded in current module context
// ============================================================================

export interface SelectionTutorTurn {
  role: "user" | "model";
  text: string;
}

export interface AskSelectionInput {
  selectedText: string;
  followUpQuestion?: string;
  history?: SelectionTutorTurn[];
  languagePref?: LanguagePreference;
  moduleContext: {
    lessonTitle?: string;
    moduleTitle: string;
    coreSummary: string;
    coreKeyPoints: string[];
    deepDive: string;
    workedExample?: string;
  };
}

const SELECTION_TUTOR_TTFT_MS = 10_000;

/**
 * Streams a concise, module-grounded micro-tutor explanation for highlighted text.
 * Waits for the first chunk before returning the ReadableStream so transient 503/429
 * errors seamlessly fail over to the next healthy model in the chain.
 */
export async function streamSelectionTutor(
  input: AskSelectionInput,
  signal?: AbortSignal,
  apiKeyOverride?: string,
): Promise<ReadableStream<Uint8Array>> {
  const { apiKey, isByok } = resolveGeminiApiKey(apiKeyOverride);

  const configuredChain = buildConfiguredModelChain();
  const { activeChain } = isByok
    ? { activeChain: configuredChain }
    : selectActiveModelChain(configuredChain);
  const ai = new GoogleGenAI({ apiKey });

  const { moduleContext, selectedText, followUpQuestion, history } = input;
  const keyPointsText = moduleContext.coreKeyPoints
    .slice(0, 6)
    .map((p) => `- ${p}`)
    .join("\n");

  const systemInstruction = `You are Lectra, a concise university micro-tutor explaining a specific phrase, formula, or code snippet highlighted by a student inside their current lesson module.

LANGUAGE & FORMATTING RULES (STRICTLY MANDATORY):
- Start DIRECTLY with the explanation. NEVER begin with greetings, pleasantries, or filler (NO "สวัสดีครับ!", "สวัสดีค่ะ", "ได้เลยครับ", "Hello!", "Sure!", "Great question!").
- Explain in clear, natural Thai (ภาษาไทย) while keeping technical terms, code identifiers, commands, and formulas in English.
- Keep answers concise, crisp, and scannable for a compact popover card (~80–160 words; 1–2 short paragraphs plus a brief list or quick example if helpful).
- NEVER use Markdown headings (#, ##, ###, ####). For short section labels, put **bold text** on its own line instead (e.g., **ตัวอย่างสั้นๆ**).
- Always place a blank line before any list, and put EVERY numbered step (1., 2., 3.) or bullet point (- ) on its own new line. Never inline "1. ... 2. ... 3. ..." in one paragraph.
- Use Markdown **bold** and \`inline code\` cleanly. Do NOT use raw LaTeX dollar-sign wrappers ($...$); write plain or Unicode notation instead (e.g., P₀, P₁, →, ×).
- Anchor your explanation directly to the module context below so terminology and examples stay 100% consistent.

CURRENT MODULE CONTEXT:
- Lesson: ${moduleContext.lessonTitle || "Lecture Lesson"}
- Module: ${moduleContext.moduleTitle}
- Core Summary: ${moduleContext.coreSummary}
${keyPointsText ? `- Core Key Points:\n${keyPointsText}` : ""}
- Deep Dive: ${moduleContext.deepDive.slice(0, 1800)}
${moduleContext.workedExample ? `- Worked Example: ${moduleContext.workedExample.slice(0, 800)}` : ""}`;

  const contents: { role: "user" | "model"; parts: { text: string }[] }[] = [];
  if (history && history.length > 0) {
    for (const turn of history.slice(-4)) {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text }],
      });
    }
  }

  if (followUpQuestion?.trim()) {
    contents.push({
      role: "user",
      parts: [
        {
          text: `เกี่ยวกับข้อความที่ไฮไลต์: "${selectedText}"\nคำถามเพิ่มเติมของนักเรียน: ${followUpQuestion.trim()}`,
        },
      ],
    });
  } else {
    contents.push({
      role: "user",
      parts: [
        {
          text: `ช่วยอธิบายข้อความ/ส่วนนี้ให้เข้าใจง่ายๆ พร้อมยกตัวอย่างสั้นๆ ถ้าช่วยให้เห็นภาพ:\n"${selectedText}"`,
        },
      ],
    });
  }

  let lastError: unknown;

  for (const model of activeChain) {
    if (isClientCancelled(signal)) {
      throw new GeminiApiError("Cancelled.", "CANCELLED", 499);
    }

    const attemptStart = Date.now();
    const localController = new AbortController();
    const onClientAbort = () => localController.abort(new DOMException("Aborted", "AbortError"));
    signal?.addEventListener("abort", onClientAbort, { once: true });

    let ttftTimedOut = false;
    const ttftTimer = setTimeout(() => {
      ttftTimedOut = true;
      localController.abort(new DOMException("TTFT timeout", "TimeoutError"));
    }, SELECTION_TUTOR_TTFT_MS);

    try {
      const thinkingConfig = getMinimalThinkingConfig(model);
      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction,
          temperature: 0.4,
          maxOutputTokens: 1024,
          ...(thinkingConfig !== undefined ? { thinkingConfig } : {}),
          abortSignal: localController.signal,
        },
      });

      const iterator = stream[Symbol.asyncIterator]();
      let firstText = "";
      let streamDone = false;

      // Wait for the first non-empty text chunk before committing to this model.
      while (!firstText && !streamDone) {
        const next = await iterator.next();
        if (next.done) {
          streamDone = true;
          break;
        }
        const piece = next.value?.text ?? "";
        if (piece) firstText = piece;
      }

      clearTimeout(ttftTimer);
      if (!firstText) {
        signal?.removeEventListener("abort", onClientAbort);
        throw new Error(`Empty tutor stream from ${model}`);
      }

      modelCooldownUntil.delete(model);
      console.info(
        `[Lectra Tutor] Streaming selection explanation via ${model} (ttft=${formatElapsed(attemptStart)})`,
      );

      const encoder = new TextEncoder();
      return new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(firstText));
        },
        async pull(controller) {
          if (streamDone) {
            signal?.removeEventListener("abort", onClientAbort);
            controller.close();
            return;
          }
          try {
            const next = await iterator.next();
            if (next.done) {
              streamDone = true;
              signal?.removeEventListener("abort", onClientAbort);
              controller.close();
              return;
            }
            const piece = next.value?.text ?? "";
            if (piece) {
              controller.enqueue(encoder.encode(piece));
            }
          } catch (err) {
            signal?.removeEventListener("abort", onClientAbort);
            if (isClientCancelled(signal)) {
              controller.close();
            } else {
              controller.error(err);
            }
          }
        },
        cancel() {
          signal?.removeEventListener("abort", onClientAbort);
          localController.abort();
        },
      });
    } catch (err) {
      clearTimeout(ttftTimer);
      signal?.removeEventListener("abort", onClientAbort);
      lastError = err;
      if (isClientCancelled(signal)) {
        throw new GeminiApiError("Cancelled.", "CANCELLED", 499);
      }
      if (isFatalAuthOrPayloadError(err)) {
        throw mapError(err, activeChain, { isByok, secret: apiKey });
      }
      if (isQuotaError(err)) {
        if (!isByok) markCooldown(model, QUOTA_COOLDOWN_MS, "quota");
      } else if (ttftTimedOut) {
        markCooldown(model, STALL_TIMEOUT_COOLDOWN_MS, "stall");
      } else if (isTransientServerError(err)) {
        markCooldown(model, SPIKE_503_COOLDOWN_MS, "503");
      }
      console.warn(
        `[Lectra Tutor] ${model} failed before first chunk (${formatElapsed(attemptStart)}): ${redactSecrets(
          err instanceof Error ? err.message.slice(0, 140) : String(err),
          apiKey,
        )}`,
      );
    }
  }

  throw mapError(lastError, activeChain, { isByok, secret: apiKey });
}
