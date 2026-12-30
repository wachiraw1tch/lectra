"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ApiErrorBody,
  BackgroundBatchStatus,
  BatchExecutionTelemetry,
  BatchInfo,
  BatchPreviousContext,
  LessonCompletenessMeta,
  LessonPipelineTelemetry,
  LessonPlan,
  OutlineExecutionTelemetry,
  SemanticOutlineResponse,
  StoredWorkspaceState,
} from "@/types/lesson";
import {
  buildGeminiHeaders,
  clearActiveLibraryId,
  clearStoredWorkspace,
  clearUserApiKey,
  DEFAULT_STUDY_FONT_SIZE,
  loadActiveLibraryId,
  loadStoredWorkspace,
  loadStudyFontSize,
  loadUserApiKey,
  saveActiveLibraryId,
  saveStoredWorkspace,
  saveStudyFontSize,
  saveUserApiKey,
  type StudyFontSize,
} from "@/lib/storage";
import {
  computePdfLessonId,
  deleteLibraryLesson,
  getLibraryLesson,
  isIncompleteLibraryRecord,
  listLibraryLessons,
  resolveRecordCompleteness,
  saveLibraryLesson,
  touchLibraryLessonOpened,
  updateLibraryLesson,
  type FailedBatchMeta,
  type LibraryLessonRecord,
} from "@/lib/storage/lessonDb";
import {
  DEFAULT_LECTRA_THEME,
  loadLectraTheme,
  saveLectraTheme,
  type LectraTheme,
} from "@/lib/theme";
import { SAMPLE_LESSON, SAMPLE_LESSON_TELEMETRY } from "@/data/sampleLesson";
import {
  getPdfPageCount,
  prepareBatchSlides,
  preScanPdfDeck,
  type PreScannedSlide,
} from "@/lib/pdf/renderSlides";
import {
  createPageBatches,
  getBatchSizeForMode,
  mergeIndexedLessonBatches,
} from "@/lib/lesson/mergeBatches";
import { validateAndHealLesson } from "@/lib/validation/lessonValidator";
import { exportLessonAsAnkiCsv, exportLessonAsMarkdown } from "@/lib/export/lessonExport";
import { Navbar } from "@/components/layout/Navbar";
import { ApiKeyModal } from "@/components/ui/ApiKeyModal";
import { GenerationLoader, type GenerationStatus } from "@/components/upload/GenerationLoader";
import { UploadStudio, type GenerateRequest } from "@/components/upload/UploadStudio";
import { StudyWorkspace, type CacheNotice } from "@/components/workspace/StudyWorkspace";

type Phase = "hydrating" | "upload" | "generating" | "workspace";

interface SessionOutlineContext {
  preScannedPages?: Map<number, PreScannedSlide>;
  courseOutline?: string;
  globalTitle?: string;
  allBatchTopics?: string[];
}

interface ActiveBatchSession {
  req: GenerateRequest;
  allBatches: BatchInfo[];
  completedMap: Map<number, LessonPlan>;
  failedBatchIndices: number[];
  stableLessonId: string;
  outline?: SessionOutlineContext;
  pipelineStartMs: number;
  telemetry: LessonPipelineTelemetry;
}

const BACKGROUND_CONCURRENCY = 3;
const WORKER_STAGGER_MS = 300;
const USD_TO_THB = 34.5;

function mergeBatchTelemetry(
  base: LessonPipelineTelemetry,
  batchTel: BatchExecutionTelemetry | undefined,
  extra: {
    totalLatencyMs: number;
    clientRetryIncrement?: number;
    mergeHealedIncrement?: number;
    completedBatches: number;
    totalBatches: number;
  },
): LessonPipelineTelemetry {
  const modelsUsed = { ...base.modelsUsed };
  if (batchTel?.usedModel) {
    modelsUsed[batchTel.usedModel] = (modelsUsed[batchTel.usedModel] ?? 0) + 1;
  }
  const estimatedCostUsd = base.estimatedCostUsd + (batchTel?.estimatedCostUsd ?? 0);
  return {
    ...base,
    totalLatencyMs: extra.totalLatencyMs,
    modelsUsed,
    fallbackCount: base.fallbackCount + (batchTel?.fallbackCount ?? 0),
    retryCount:
      base.retryCount + (batchTel?.retryCount ?? 0) + (extra.clientRetryIncrement ?? 0),
    healedIssuesCount:
      base.healedIssuesCount +
      (batchTel?.healedIssuesCount ?? 0) +
      (extra.mergeHealedIncrement ?? 0),
    visionSlidesCount: base.visionSlidesCount + (batchTel?.visionSlidesCount ?? 0),
    textOnlySlidesCount: base.textOnlySlidesCount + (batchTel?.textOnlySlidesCount ?? 0),
    inputTokens: base.inputTokens + (batchTel?.inputTokens ?? 0),
    outputTokens: base.outputTokens + (batchTel?.outputTokens ?? 0),
    estimatedCostUsd,
    estimatedCostThb: estimatedCostUsd * USD_TO_THB,
    completedBatches: extra.completedBatches,
    totalBatches: extra.totalBatches,
  };
}

function waitWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0 || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function buildCompletenessMeta(
  allBatches: BatchInfo[],
  completedMap: Map<number, LessonPlan>,
  startPage: number,
  endPage: number,
): LessonCompletenessMeta {
  const expectedSlidesCount = Math.max(1, endPage - startPage + 1);
  const loadedSlidesCount = allBatches
    .filter((b) => completedMap.has(b.batchIndex))
    .reduce((sum, b) => sum + Math.max(0, b.pageEnd - b.pageStart + 1), 0);
  const pendingRanges = allBatches
    .filter((b) => !completedMap.has(b.batchIndex))
    .map((b) => ({ pageStart: b.pageStart, pageEnd: b.pageEnd }));
  return {
    isComplete: pendingRanges.length === 0,
    expectedSlidesCount,
    loadedSlidesCount: Math.min(loadedSlidesCount, expectedSlidesCount),
    completedBatches: completedMap.size,
    totalBatches: allBatches.length,
    pendingRanges,
  };
}

const freshState = (
  lesson: LessonPlan,
  isDemo: boolean,
  telemetry?: LessonPipelineTelemetry,
  completeness?: LessonCompletenessMeta,
): StoredWorkspaceState => ({
  lesson,
  isDemo,
  view: "study",
  activeModuleIndex: 0,
  completedModuleIds: [],
  quizAnswers: {},
  quizFinished: false,
  quizStats: {},
  telemetry,
  completeness,
});

function stateFromLibraryRecord(
  record: LibraryLessonRecord,
  options?: { markCacheHit?: boolean },
): StoredWorkspaceState {
  const maxIndex = Math.max(record.lesson.modules.length - 1, 0);
  const baseTel: LessonPipelineTelemetry = record.telemetry ?? {
    totalLatencyMs: 0,
    timeToFirstBatchMs: 0,
    modelsUsed: {},
    fallbackCount: 0,
    retryCount: 0,
    healedIssuesCount: 0,
    visionSlidesCount: 0,
    textOnlySlidesCount: record.pageCount ?? 0,
    inputTokens: 0,
    outputTokens: 0,
    estimatedCostUsd: 0,
    estimatedCostThb: 0,
    cacheHit: true,
  };
  return {
    lesson: record.lesson,
    isDemo: false,
    view: "study",
    activeModuleIndex: Math.min(Math.max(record.activeModuleIndex ?? 0, 0), maxIndex),
    completedModuleIds: record.completedModuleIds ?? [],
    quizAnswers: record.quizAnswers ?? {},
    quizFinished: record.quizFinished ?? false,
    quizStats: record.quizStats ?? {},
    telemetry: options?.markCacheHit ? { ...baseTel, cacheHit: true } : baseTel,
    completeness: resolveRecordCompleteness(record) ?? undefined,
  };
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof Error && err.name === "AbortError") return true;
  return false;
}

function isEditableTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  return Boolean(el.closest("input, textarea, select, [contenteditable='true']"));
}

function isInteractiveTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  return Boolean(
    el.closest("input, textarea, select, button, a, [role='button'], [contenteditable='true']"),
  );
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>("hydrating");
  const [ws, setWs] = useState<StoredWorkspaceState | null>(null);
  const [error, setError] = useState<ApiErrorBody | null>(null);
  const [genStatus, setGenStatus] = useState<GenerationStatus | null>(null);
  const [bgStatus, setBgStatus] = useState<BackgroundBatchStatus | null>(null);
  const [fontSize, setFontSize] = useState<StudyFontSize>(DEFAULT_STUDY_FONT_SIZE);
  const [theme, setTheme] = useState<LectraTheme>(DEFAULT_LECTRA_THEME);
  const [focusMode, setFocusMode] = useState(false);
  const [libraryItems, setLibraryItems] = useState<LibraryLessonRecord[]>([]);
  const [cacheNotice, setCacheNotice] = useState<CacheNotice | null>(null);
  const [userApiKey, setUserApiKey] = useState("");
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const batchSessionRef = useRef<ActiveBatchSession | null>(null);
  const activeLibraryIdRef = useRef<string | null>(null);
  const cachedSourceReqRef = useRef<GenerateRequest | null>(null);

  const refreshLibrary = useCallback(async () => {
    const items = await listLibraryLessons();
    setLibraryItems(items);
  }, []);

  // Hydrate preferences, IndexedDB library, and active workspace after mount (avoids SSR mismatch).
  useEffect(() => {
    let cancelled = false;
    const savedFontSize = loadStudyFontSize();
    const savedTheme = loadLectraTheme();
    const savedApiKey = loadUserApiKey();
    /* eslint-disable react-hooks/set-state-in-effect */
    setFontSize(savedFontSize);
    setTheme(savedTheme);
    setUserApiKey(savedApiKey);
    /* eslint-enable react-hooks/set-state-in-effect */

    void (async () => {
      const items = await listLibraryLessons();
      if (!cancelled) setLibraryItems(items);

      // Prefer IndexedDB record pointed to by activeLibraryId (handles large 80-page decks).
      const activeLibId = loadActiveLibraryId();
      if (activeLibId) {
        const record = await getLibraryLesson(activeLibId);
        if (!cancelled && record) {
          activeLibraryIdRef.current = record.id;
          setWs(stateFromLibraryRecord(record));
          setPhase("workspace");
          return;
        }
      }

      // Fallback to localStorage workspace (Demo Mode or legacy lessons).
      const stored = loadStoredWorkspace();
      if (cancelled) return;
      if (stored) {
        if (!stored.isDemo) {
          const matching = await getLibraryLesson(stored.lesson.id);
          if (cancelled) return;
          if (matching) {
            activeLibraryIdRef.current = matching.id;
            saveActiveLibraryId(matching.id);
          }
        }
        setWs(stored);
        setPhase("workspace");
      } else {
        setPhase("upload");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Sync font size CSS variable whenever fontSize changes.
  useEffect(() => {
    document.documentElement.style.setProperty("--lectra-font-size", `${fontSize}px`);
  }, [fontSize]);

  // Sync data-theme attribute whenever theme changes.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const handleFontSizeChange = useCallback((next: StudyFontSize) => {
    setFontSize(next);
    saveStudyFontSize(next);
  }, []);

  const handleThemeChange = useCallback((next: LectraTheme) => {
    setTheme(next);
    saveLectraTheme(next);
  }, []);

  const toggleFocusMode = useCallback(() => {
    setFocusMode((prev) => !prev);
  }, []);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const handleExportMarkdown = useCallback(() => {
    if (!ws?.lesson) return;
    exportLessonAsMarkdown(ws.lesson);
  }, [ws]);

  const handleSaveApiKey = useCallback((nextKey: string) => {
    saveUserApiKey(nextKey);
    setUserApiKey(nextKey.trim());
  }, []);

  const handleClearApiKey = useCallback(() => {
    clearUserApiKey();
    setUserApiKey("");
  }, []);

  const handleExportAnki = useCallback(() => {
    if (!ws?.lesson) return;
    exportLessonAsAnkiCsv(ws.lesson);
  }, [ws]);

  // Global workspace shortcuts: F (Focus Mode) and ArrowLeft / ArrowRight (Prev / Next module).
  useEffect(() => {
    if (phase !== "workspace") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key.toLowerCase() === "f" && !e.repeat) {
        if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
        e.preventDefault();
        setFocusMode((prev) => !prev);
        return;
      }

      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if (e.shiftKey) return;
        if (isInteractiveTarget(e.target) || isInteractiveTarget(document.activeElement)) return;
        setWs((prev) => {
          if (!prev || prev.view !== "study") return prev;
          const delta = e.key === "ArrowRight" ? 1 : -1;
          const nextIdx = prev.activeModuleIndex + delta;
          if (nextIdx < 0 || nextIdx >= prev.lesson.modules.length) return prev;
          window.scrollTo({ top: 0, behavior: "smooth" });
          return { ...prev, activeModuleIndex: nextIdx };
        });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase]);

  // Abort any in-flight generation on unmount.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Persist on every workspace change (localStorage + IndexedDB progress for library lessons).
  useEffect(() => {
    if (!ws) return;
    saveStoredWorkspace(ws);
    if (!ws.isDemo && activeLibraryIdRef.current === ws.lesson.id) {
      void updateLibraryLesson(ws.lesson.id, {
        completedModuleIds: ws.completedModuleIds,
        activeModuleIndex: ws.activeModuleIndex,
        quizAnswers: ws.quizAnswers,
        quizFinished: ws.quizFinished,
        quizStats: ws.quizStats,
        lastOpenedAt: Date.now(),
      });
    }
  }, [ws]);

  const update = useCallback((fn: (s: StoredWorkspaceState) => StoredWorkspaceState) => {
    setWs((s) => (s ? fn(s) : s));
  }, []);

  const openFromLibrary = useCallback(
    (record: LibraryLessonRecord, sourceReq?: GenerateRequest) => {
      abortRef.current?.abort();
      abortRef.current = null;
      batchSessionRef.current = null;
      setBgStatus(null);
      setError(null);
      setGenStatus(null);

      activeLibraryIdRef.current = record.id;
      saveActiveLibraryId(record.id);
      cachedSourceReqRef.current = sourceReq ?? null;
      setCacheNotice({ fromUpload: Boolean(sourceReq), fileName: record.fileName });

      setWs(stateFromLibraryRecord(record, { markCacheHit: true }));
      setPhase("workspace");

      void touchLibraryLessonOpened(record.id).then(() => refreshLibrary());
    },
    [refreshLibrary],
  );

  const handleDeleteLibraryItem = useCallback(
    async (id: string) => {
      await deleteLibraryLesson(id);
      if (loadActiveLibraryId() === id) {
        clearActiveLibraryId();
      }
      if (activeLibraryIdRef.current === id) {
        activeLibraryIdRef.current = null;
      }
      await refreshLibrary();
    },
    [refreshLibrary],
  );

  const startDemo = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    batchSessionRef.current = null;
    activeLibraryIdRef.current = null;
    cachedSourceReqRef.current = null;
    clearActiveLibraryId();
    setBgStatus(null);
    setCacheNotice(null);
    setError(null);
    const { lesson: healedSample } = validateAndHealLesson(SAMPLE_LESSON);
    setWs(freshState(healedSample, true, SAMPLE_LESSON_TELEMETRY));
    setPhase("workspace");
  };

  const clearAll = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    batchSessionRef.current = null;
    activeLibraryIdRef.current = null;
    cachedSourceReqRef.current = null;
    clearStoredWorkspace();
    clearActiveLibraryId();
    setWs(null);
    setError(null);
    setGenStatus(null);
    setBgStatus(null);
    setCacheNotice(null);
    setPhase("upload");
    void refreshLibrary();
  };

  const cancelForegroundGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    batchSessionRef.current = null;
    setGenStatus(null);
    setBgStatus(null);
    setError(null);
    setPhase("upload");
  };

  const cancelBackgroundGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBgStatus(null);
  };

  const runSingleBatch = async (
    req: GenerateRequest,
    batch: BatchInfo,
    previousContext: BatchPreviousContext | undefined,
    signal: AbortSignal,
    sessionOutline?: SessionOutlineContext,
    onRenderProgress?: (current: number, total: number) => void,
    onAnalyzing?: () => void,
  ): Promise<{ lesson: LessonPlan; batchTelemetry?: BatchExecutionTelemetry }> => {
    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const { slides, telemetry } = await prepareBatchSlides(
      req.file,
      batch.pageStart,
      batch.pageEnd,
      onRenderProgress,
      signal,
      sessionOutline?.preScannedPages,
    );

    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    onAnalyzing?.();

    const res = await fetch("/api/generate-lesson", {
      method: "POST",
      headers: buildGeminiHeaders(),
      signal,
      body: JSON.stringify({
        slides,
        telemetry,
        mode: req.mode,
        languagePref: req.languagePref,
        previousContext,
        batchInfo: batch,
        courseOutline: sessionOutline?.courseOutline,
        globalTitle: sessionOutline?.globalTitle,
        topicFocus: batch.topicFocus,
        allBatchTopics: sessionOutline?.allBatchTopics,
      }),
    });

    let data: {
      lesson?: LessonPlan;
      usedModel?: string;
      batchTelemetry?: BatchExecutionTelemetry;
    } & Partial<ApiErrorBody> = {};
    try {
      data = await res.json();
    } catch (parseErr) {
      if (isAbortError(parseErr, signal)) throw parseErr;
      throw {
        error: `Server returned an unreadable response (HTTP ${res.status}).`,
        code: "BAD_RESPONSE",
      } satisfies ApiErrorBody;
    }

    if (!res.ok || !data.lesson) {
      const batchPrefix =
        batch.totalBatches > 1
          ? `Batch ${batch.batchIndex}/${batch.totalBatches} (slides ${batch.pageStart}–${batch.pageEnd}): `
          : "";
      throw {
        error: `${batchPrefix}${data.error ?? "Failed to generate the lesson."}`,
        code: data.code ?? "UNKNOWN",
        hint: data.hint,
      } satisfies ApiErrorBody;
    }

    return { lesson: data.lesson, batchTelemetry: data.batchTelemetry };
  };

  const runBatchesInBackground = (
    session: ActiveBatchSession,
    batchesToRun: BatchInfo[],
    controller: AbortController,
  ) => {
    const { signal } = controller;
    const { req, allBatches, completedMap, stableLessonId } = session;
    const totalBatches = allBatches.length;
    const pendingBatches = new Map<number, BatchInfo>(
      batchesToRun.map((b) => [b.batchIndex, b]),
    );
    const failedSet = new Set<number>();

    const buildFailedMeta = (): FailedBatchMeta | null => {
      if (failedSet.size === 0) return null;
      const sortedFailed = Array.from(failedSet).sort((a, b) => a - b);
      return {
        totalBatches,
        completedBatches: completedMap.size,
        failedBatchIndices: sortedFailed,
        error: `Batch ${sortedFailed.join(", ")} couldn't load. Showing the ${completedMap.size}/${totalBatches} loaded batches.`,
      };
    };

    const buildStatus = (): BackgroundBatchStatus | null => {
      const remaining = Array.from(pendingBatches.values()).sort(
        (a, b) => a.batchIndex - b.batchIndex,
      );
      if (remaining.length > 0) {
        return {
          totalBatches,
          completedBatches: completedMap.size,
          activeBatchIndex: remaining[0].batchIndex,
          remainingPageStart: remaining[0].pageStart,
          remainingPageEnd: remaining[remaining.length - 1].pageEnd,
        };
      }
      if (failedSet.size > 0) {
        const sortedFailed = Array.from(failedSet).sort((a, b) => a - b);
        session.failedBatchIndices = sortedFailed;
        return {
          totalBatches,
          completedBatches: completedMap.size,
          activeBatchIndex: totalBatches,
          remainingPageStart: 0,
          remainingPageEnd: 0,
          failedBatches: sortedFailed.length,
          error: `Batch ${sortedFailed.join(", ")} couldn't load. Showing the ${completedMap.size}/${totalBatches} loaded batches.`,
        };
      }
      session.failedBatchIndices = [];
      return null;
    };

    setBgStatus(buildStatus());

    const queue = [...batchesToRun];
    const autoRetried = new Set<number>();
    const workerCount = Math.min(BACKGROUND_CONCURRENCY, queue.length);

    const worker = async (workerIndex: number) => {
      if (workerIndex > 0) {
        await waitWithAbort(workerIndex * WORKER_STAGGER_MS, signal);
        if (signal.aborted) return;
      }

      while (queue.length > 0 && !signal.aborted) {
        const batch = queue.shift();
        if (!batch) break;

        // Snapshot latest continuity context from all completed batches so far.
        const sortedCompleted = Array.from(completedMap.entries())
          .sort(([a], [b]) => a - b)
          .map(([, l]) => l);
        const context: BatchPreviousContext | undefined =
          sortedCompleted.length > 0
            ? {
                lessonTitle: sortedCompleted[0].lessonTitle,
                coveredModuleTitles: sortedCompleted.flatMap((l) => l.modules.map((m) => m.title)),
                detectedLanguage: sortedCompleted[0].detectedLanguage,
              }
            : undefined;

        try {
          const { lesson: batchLesson, batchTelemetry } = await runSingleBatch(
            req,
            batch,
            context,
            signal,
            session.outline,
          );
          if (signal.aborted) return;

          completedMap.set(batch.batchIndex, batchLesson);
          pendingBatches.delete(batch.batchIndex);
          failedSet.delete(batch.batchIndex);

          // Always merge sorted by batchIndex and run deterministic validation before saving to IndexedDB.
          const rawMerged = mergeIndexedLessonBatches(
            Array.from(completedMap.entries()).map(([batchIndex, lesson]) => ({
              batchIndex,
              lesson,
            })),
            stableLessonId,
          );
          const { lesson: mergedLesson, healedIssuesCount: mergeHealed } =
            validateAndHealLesson(rawMerged);

          const updatedTelemetry = mergeBatchTelemetry(session.telemetry, batchTelemetry, {
            totalLatencyMs: Math.round(performance.now() - session.pipelineStartMs),
            mergeHealedIncrement: mergeHealed,
            completedBatches: completedMap.size,
            totalBatches,
          });
          session.telemetry = updatedTelemetry;

          // Persist updated merged lesson, completeness, telemetry & failed batch metadata into IndexedDB immediately.
          const updatedCompleteness = buildCompletenessMeta(
            allBatches,
            completedMap,
            req.startPage,
            req.endPage,
          );
          void updateLibraryLesson(stableLessonId, {
            lesson: mergedLesson,
            title: mergedLesson.lessonTitle,
            failedBatchMeta: buildFailedMeta(),
            completeness: updatedCompleteness,
            telemetry: updatedTelemetry,
            lastOpenedAt: Date.now(),
          });

          // Seamlessly merge into active workspace while pinning the user's current module & scroll.
          setWs((prev) => {
            if (!prev || prev.lesson.id !== stableLessonId) return prev;
            const currentModuleId = prev.lesson.modules[prev.activeModuleIndex]?.id;
            const preservedIndex = currentModuleId
              ? mergedLesson.modules.findIndex((m) => m.id === currentModuleId)
              : -1;
            return {
              ...prev,
              lesson: mergedLesson,
              activeModuleIndex: preservedIndex >= 0 ? preservedIndex : prev.activeModuleIndex,
              telemetry: updatedTelemetry,
              completeness: updatedCompleteness,
            };
          });
        } catch (err) {
          if (isAbortError(err, signal)) return;
          const errCode =
            err && typeof err === "object" && "code" in err
              ? String((err as { code?: unknown }).code ?? "")
              : "";
          const canAutoRetry =
            !autoRetried.has(batch.batchIndex) &&
            errCode !== "INVALID_API_KEY" &&
            errCode !== "MISSING_API_KEY" &&
            errCode !== "PAYLOAD_TOO_LARGE";

          if (canAutoRetry) {
            autoRetried.add(batch.batchIndex);
            session.telemetry = {
              ...session.telemetry,
              retryCount: session.telemetry.retryCount + 1,
            };
            queue.push(batch);
            console.warn(
              `[Lectra] Background batch ${batch.batchIndex}/${totalBatches} hit a transient error; re-queuing once automatically...`,
              err,
            );
          } else {
            pendingBatches.delete(batch.batchIndex);
            failedSet.add(batch.batchIndex);
            console.warn(
              `[Lectra] Background batch ${batch.batchIndex}/${totalBatches} failed (recoverable):`,
              err,
            );
          }
        }

        if (!signal.aborted) {
          setBgStatus(buildStatus());
        }
      }
    };

    void Promise.all(Array.from({ length: workerCount }, (_, idx) => worker(idx))).finally(() => {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (!signal.aborted) {
        const finalTelemetry: LessonPipelineTelemetry = {
          ...session.telemetry,
          totalLatencyMs: Math.round(performance.now() - session.pipelineStartMs),
        };
        session.telemetry = finalTelemetry;
        const finalCompleteness = buildCompletenessMeta(
          allBatches,
          completedMap,
          req.startPage,
          req.endPage,
        );
        setWs((prev) =>
          prev && prev.lesson.id === stableLessonId
            ? { ...prev, telemetry: finalTelemetry, completeness: finalCompleteness }
            : prev,
        );
        void updateLibraryLesson(stableLessonId, {
          failedBatchMeta: buildFailedMeta(),
          completeness: finalCompleteness,
          telemetry: finalTelemetry,
          lastOpenedAt: Date.now(),
        }).then(() => refreshLibrary());
      }
    });
  };

  const retryFailedBatches = () => {
    const session = batchSessionRef.current;
    if (!session || session.failedBatchIndices.length === 0) return;

    const failedSet = new Set(session.failedBatchIndices);
    const toRetry = session.allBatches.filter((b) => failedSet.has(b.batchIndex));
    if (toRetry.length === 0) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    session.failedBatchIndices = [];
    session.telemetry = {
      ...session.telemetry,
      retryCount: session.telemetry.retryCount + toRetry.length,
    };

    runBatchesInBackground(session, toRetry, controller);
  };

  const generate = async (req: GenerateRequest, options?: { forceRegenerate?: boolean }) => {
    setError(null);

    // Compute PDF + mode SHA-256 fingerprint first and serve instant cache hit unless regenerating.
    let fingerprint = `lesson-${Date.now()}`;
    try {
      fingerprint = await computePdfLessonId(req.file, req.mode);
      if (!options?.forceRegenerate) {
        const existing = await getLibraryLesson(fingerprint);
        if (existing && !isIncompleteLibraryRecord(existing)) {
          openFromLibrary(existing, req);
          return;
        }
      }
    } catch {
      // Proceed with fallback lesson ID if hashing fails unexpectedly
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    batchSessionRef.current = null;
    const { signal } = controller;

    setBgStatus(null);
    setCacheNotice(null);
    setPhase("generating");

    const pipelineStartMs = performance.now();
    let outlineTelemetry: OutlineExecutionTelemetry | undefined;

    const fallbackBatches = createPageBatches(
      req.startPage,
      req.endPage,
      getBatchSizeForMode(req.mode),
    );
    let batches: BatchInfo[] = fallbackBatches;
    let sessionOutline: SessionOutlineContext | undefined;

    try {
      setGenStatus({
        phase: "planning",
        batchIndex: 1,
        totalBatches: fallbackBatches.length,
        pageStart: req.startPage,
        pageEnd: req.endPage,
        completedBatches: 0,
      });

      // Pre-scan all selected slides once (fast text + visual operator detection, no canvas rendering).
      let pdfTotalPages = req.pageCount;
      let deckTelemetry: { visionSlidesCount: number; textOnlySlidesCount: number } | undefined;

      try {
        const preScan = await preScanPdfDeck(req.file, req.startPage, req.endPage, undefined, signal);
        pdfTotalPages = preScan.totalPages;
        deckTelemetry = preScan.telemetry;
        sessionOutline = { preScannedPages: preScan.pages };

        if (!signal.aborted) {
          setGenStatus({
            phase: "planning",
            batchIndex: 1,
            totalBatches: fallbackBatches.length,
            pageStart: req.startPage,
            pageEnd: req.endPage,
            completedBatches: 0,
            visionSlidesCount: preScan.telemetry.visionSlidesCount,
            textOnlySlidesCount: preScan.telemetry.textOnlySlidesCount,
          });
        }

        // Pass 0: Lightweight text-only semantic outline (~8.5s client cap, graceful fallback on any error).
        try {
          const outlineTimeout = AbortSignal.timeout(8500);
          const outlineSignal = AbortSignal.any([signal, outlineTimeout]);
          const outlineRes = await fetch("/api/plan-outline", {
            method: "POST",
            headers: buildGeminiHeaders(),
            signal: outlineSignal,
            body: JSON.stringify({
              slides: preScan.summaries,
              startPage: req.startPage,
              endPage: req.endPage,
              languagePref: req.languagePref,
            }),
          });
          if (outlineRes.ok) {
            const plan = (await outlineRes.json()) as SemanticOutlineResponse;
            if (plan.outlineTelemetry) {
              outlineTelemetry = plan.outlineTelemetry;
            }
            if (Array.isArray(plan.batches) && plan.batches.length > 0) {
              const totalBatches = plan.batches.length;
              batches = plan.batches.map((b, i) => ({
                batchIndex: i + 1,
                totalBatches,
                pageStart: b.startSlide,
                pageEnd: b.endSlide,
                topicFocus: b.topicFocus,
              }));
              sessionOutline = {
                preScannedPages: preScan.pages,
                globalTitle: plan.globalTitle,
                courseOutline: plan.courseOutline,
                allBatchTopics: batches.map(
                  (b) => `Slides ${b.pageStart}–${b.pageEnd}: ${b.topicFocus ?? ""}`,
                ),
              };
            }
          }
        } catch (outlineErr) {
          if (isAbortError(outlineErr, signal)) {
            throw outlineErr;
          }
          console.warn(
            "[Lectra] Pass 0 semantic outline fell back to deterministic batching:",
            outlineErr,
          );
        }
      } catch (preScanErr) {
        if (isAbortError(preScanErr, signal)) {
          throw preScanErr;
        }
        console.warn("[Lectra] Pre-scan fell back to per-batch extraction:", preScanErr);
      }

      if (signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      const resolvedTotalPages =
        pdfTotalPages ?? (await getPdfPageCount(req.file).catch(() => req.endPage));
      const firstBatch = batches[0];

      setGenStatus({
        phase: "rendering",
        batchIndex: firstBatch.batchIndex,
        totalBatches: firstBatch.totalBatches,
        pageStart: firstBatch.pageStart,
        pageEnd: firstBatch.pageEnd,
        renderCurrent: 1,
        renderTotal: firstBatch.pageEnd - firstBatch.pageStart + 1,
        completedBatches: 0,
        visionSlidesCount: deckTelemetry?.visionSlidesCount,
        textOnlySlidesCount: deckTelemetry?.textOnlySlidesCount,
      });

      const { lesson: batch1Lesson, batchTelemetry: batch1Telemetry } = await runSingleBatch(
        req,
        firstBatch,
        undefined,
        signal,
        sessionOutline,
        (current, total) => {
          if (signal.aborted) return;
          setGenStatus({
            phase: "rendering",
            batchIndex: firstBatch.batchIndex,
            totalBatches: firstBatch.totalBatches,
            pageStart: firstBatch.pageStart,
            pageEnd: firstBatch.pageEnd,
            renderCurrent: current,
            renderTotal: total,
            completedBatches: 0,
            visionSlidesCount: deckTelemetry?.visionSlidesCount,
            textOnlySlidesCount: deckTelemetry?.textOnlySlidesCount,
          });
        },
        () => {
          if (signal.aborted) return;
          setGenStatus({
            phase: "analyzing",
            batchIndex: firstBatch.batchIndex,
            totalBatches: firstBatch.totalBatches,
            pageStart: firstBatch.pageStart,
            pageEnd: firstBatch.pageEnd,
            completedBatches: 0,
            visionSlidesCount: deckTelemetry?.visionSlidesCount,
            textOnlySlidesCount: deckTelemetry?.textOnlySlidesCount,
          });
        },
      );

      if (signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      const stableLessonId = fingerprint;
      const completedMap = new Map<number, LessonPlan>([[1, batch1Lesson]]);
      const rawInitialLesson = mergeIndexedLessonBatches(
        [{ batchIndex: 1, lesson: batch1Lesson }],
        stableLessonId,
      );
      const { lesson: initialLesson, healedIssuesCount: initialMergeHealed } =
        validateAndHealLesson(rawInitialLesson);

      const timeToFirstBatchMs = Math.round(performance.now() - pipelineStartMs);
      const baseModelsUsed: Record<string, number> = {};
      if (outlineTelemetry?.usedModel) {
        baseModelsUsed[outlineTelemetry.usedModel] = 1;
      }
      const baseCostUsd = outlineTelemetry?.estimatedCostUsd ?? 0;
      const seedTelemetry: LessonPipelineTelemetry = {
        totalLatencyMs: timeToFirstBatchMs,
        timeToFirstBatchMs,
        outlineLatencyMs: outlineTelemetry?.latencyMs,
        modelsUsed: baseModelsUsed,
        fallbackCount: outlineTelemetry?.fallbackCount ?? 0,
        retryCount: 0,
        healedIssuesCount: 0,
        visionSlidesCount: 0,
        textOnlySlidesCount: 0,
        inputTokens: outlineTelemetry?.inputTokens ?? 0,
        outputTokens: outlineTelemetry?.outputTokens ?? 0,
        estimatedCostUsd: baseCostUsd,
        estimatedCostThb: baseCostUsd * USD_TO_THB,
        cacheHit: false,
        completedBatches: 1,
        totalBatches: batches.length,
      };
      const initialTelemetry = mergeBatchTelemetry(seedTelemetry, batch1Telemetry, {
        totalLatencyMs: timeToFirstBatchMs,
        mergeHealedIncrement: initialMergeHealed,
        completedBatches: 1,
        totalBatches: batches.length,
      });

      // Save Batch 1 immediately into IndexedDB and mark as active library lesson.
      const now = Date.now();
      activeLibraryIdRef.current = stableLessonId;
      saveActiveLibraryId(stableLessonId);
      cachedSourceReqRef.current = { ...req, pageCount: resolvedTotalPages };

      const initialCompleteness = buildCompletenessMeta(
        batches,
        completedMap,
        req.startPage,
        req.endPage,
      );

      await saveLibraryLesson({
        id: stableLessonId,
        fileName: req.file.name,
        title: initialLesson.lessonTitle,
        mode: req.mode,
        languagePref: req.languagePref,
        pageCount: resolvedTotalPages,
        startPage: req.startPage,
        endPage: req.endPage,
        createdAt: now,
        lastOpenedAt: now,
        lesson: initialLesson,
        failedBatchMeta: null,
        completeness: initialCompleteness,
        completedModuleIds: [],
        activeModuleIndex: 0,
        quizAnswers: {},
        quizFinished: false,
        quizStats: {},
        telemetry: initialTelemetry,
      });
      void refreshLibrary();

      // Immediately enter Study Workspace after Batch 1 so the user can start learning right away.
      setGenStatus(null);
      setWs(freshState(initialLesson, false, initialTelemetry, initialCompleteness));
      setPhase("workspace");

      const remainingBatches = batches.slice(1);
      if (remainingBatches.length > 0) {
        const session: ActiveBatchSession = {
          req: { ...req, pageCount: resolvedTotalPages },
          allBatches: batches,
          completedMap,
          failedBatchIndices: [],
          stableLessonId,
          outline: sessionOutline,
          pipelineStartMs,
          telemetry: initialTelemetry,
        };
        batchSessionRef.current = session;
        runBatchesInBackground(session, remainingBatches, controller);
      } else if (abortRef.current === controller) {
        abortRef.current = null;
      }
    } catch (e) {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setGenStatus(null);
      setBgStatus(null);

      if (isAbortError(e, signal)) {
        setError(null);
        setPhase("upload");
        return;
      }

      const body: ApiErrorBody =
        e && typeof e === "object" && "error" in e
          ? (e as ApiErrorBody)
          : {
              error: e instanceof Error ? e.message : "Something went wrong.",
              code: "CLIENT_ERROR",
              hint: "Check your connection and try again.",
            };
      setError(body);
      setPhase("upload");
    }
  };

  const handleRegenerate = () => {
    const req = cachedSourceReqRef.current;
    if (!req) return;
    setCacheNotice(null);
    void generate(req, { forceRegenerate: true });
  };

  return (
    <div className="min-h-screen">
      <Navbar
        mode={phase === "workspace" ? ws?.lesson.mode : undefined}
        isDemo={phase === "workspace" ? ws?.isDemo : false}
        fontSize={phase === "workspace" ? fontSize : undefined}
        onFontSizeChange={phase === "workspace" ? handleFontSizeChange : undefined}
        theme={theme}
        onThemeChange={handleThemeChange}
        focusMode={phase === "workspace" ? focusMode : false}
        onToggleFocusMode={phase === "workspace" ? toggleFocusMode : undefined}
        onPrint={phase === "workspace" ? handlePrint : undefined}
        onExportMarkdown={phase === "workspace" && ws ? handleExportMarkdown : undefined}
        onExportAnki={phase === "workspace" && ws ? handleExportAnki : undefined}
        hasCustomKey={Boolean(userApiKey)}
        onOpenApiKey={() => setApiKeyModalOpen(true)}
        onClear={phase === "workspace" ? clearAll : undefined}
      />
      {phase === "hydrating" && null}
      {phase === "upload" && (
        <UploadStudio
          error={error}
          libraryItems={libraryItems}
          hasCustomKey={Boolean(userApiKey)}
          onGenerate={(req) => void generate(req)}
          onDemo={startDemo}
          onOpenApiKey={() => setApiKeyModalOpen(true)}
          onOpenLibraryItem={(rec) => openFromLibrary(rec)}
          onDeleteLibraryItem={(id) => void handleDeleteLibraryItem(id)}
          onCacheHit={(rec, sourceReq) => openFromLibrary(rec, sourceReq)}
        />
      )}
      {phase === "generating" && genStatus && (
        <GenerationLoader status={genStatus} onCancel={cancelForegroundGeneration} />
      )}
      {phase === "workspace" && ws && (
        <StudyWorkspace
          state={ws}
          focusMode={focusMode}
          backgroundStatus={bgStatus}
          cacheNotice={cacheNotice}
          onChange={update}
          onCancelBackground={cancelBackgroundGeneration}
          onRetryFailedBatches={retryFailedBatches}
          onDismissBackgroundError={() => setBgStatus(null)}
          onRegenerate={cacheNotice?.fromUpload ? handleRegenerate : undefined}
          onReupload={clearAll}
          onDismissCacheNotice={() => setCacheNotice(null)}
        />
      )}
      {apiKeyModalOpen && (
        <ApiKeyModal
          initialKey={userApiKey}
          onSave={handleSaveApiKey}
          onClear={handleClearApiKey}
          onClose={() => setApiKeyModalOpen(false)}
        />
      )}
    </div>
  );
}
