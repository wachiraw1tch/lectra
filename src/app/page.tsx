"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ApiErrorBody,
  BackgroundBatchStatus,
  BatchInfo,
  BatchPreviousContext,
  LessonPlan,
  StoredWorkspaceState,
} from "@/types/lesson";
import {
  clearActiveLibraryId,
  clearStoredWorkspace,
  DEFAULT_STUDY_FONT_SIZE,
  loadActiveLibraryId,
  loadStoredWorkspace,
  loadStudyFontSize,
  saveActiveLibraryId,
  saveStoredWorkspace,
  saveStudyFontSize,
  type StudyFontSize,
} from "@/lib/storage";
import {
  computePdfLessonId,
  deleteLibraryLesson,
  getLibraryLesson,
  listLibraryLessons,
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
import { DEMO_LESSON } from "@/lib/demo/httpTcpLesson";
import { getPdfPageCount, renderPdfRangeToImages } from "@/lib/pdf/renderSlides";
import {
  createPageBatches,
  getBatchSizeForMode,
  mergeIndexedLessonBatches,
} from "@/lib/lesson/mergeBatches";
import { Navbar } from "@/components/layout/Navbar";
import { GenerationLoader, type GenerationStatus } from "@/components/upload/GenerationLoader";
import { UploadStudio, type GenerateRequest } from "@/components/upload/UploadStudio";
import { StudyWorkspace, type CacheNotice } from "@/components/workspace/StudyWorkspace";

type Phase = "hydrating" | "upload" | "generating" | "workspace";

interface ActiveBatchSession {
  req: GenerateRequest;
  allBatches: BatchInfo[];
  completedMap: Map<number, LessonPlan>;
  failedBatchIndices: number[];
  stableLessonId: string;
}

const BACKGROUND_CONCURRENCY = 3;
const WORKER_STAGGER_MS = 300;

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

const freshState = (lesson: LessonPlan, isDemo: boolean): StoredWorkspaceState => ({
  lesson,
  isDemo,
  view: "study",
  activeModuleIndex: 0,
  completedModuleIds: [],
  quizAnswers: {},
  quizFinished: false,
});

function stateFromLibraryRecord(record: LibraryLessonRecord): StoredWorkspaceState {
  const maxIndex = Math.max(record.lesson.modules.length - 1, 0);
  return {
    lesson: record.lesson,
    isDemo: false,
    view: "study",
    activeModuleIndex: Math.min(Math.max(record.activeModuleIndex ?? 0, 0), maxIndex),
    completedModuleIds: record.completedModuleIds ?? [],
    quizAnswers: record.quizAnswers ?? {},
    quizFinished: record.quizFinished ?? false,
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
    /* eslint-disable react-hooks/set-state-in-effect */
    setFontSize(savedFontSize);
    setTheme(savedTheme);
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

      setWs(stateFromLibraryRecord(record));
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
    setWs(freshState(DEMO_LESSON, true));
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
    onRenderProgress?: (current: number, total: number) => void,
    onAnalyzing?: () => void,
  ): Promise<LessonPlan> => {
    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const slides = await renderPdfRangeToImages(
      req.file,
      batch.pageStart,
      batch.pageEnd,
      onRenderProgress,
      signal,
    );

    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    onAnalyzing?.();

    const res = await fetch("/api/generate-lesson", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        slides,
        mode: req.mode,
        languagePref: req.languagePref,
        previousContext,
        batchInfo: batch,
      }),
    });

    let data: { lesson?: LessonPlan; usedModel?: string } & Partial<ApiErrorBody> = {};
    try {
      data = await res.json();
    } catch {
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

    return data.lesson;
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
          const batchLesson = await runSingleBatch(req, batch, context, signal);
          if (signal.aborted) return;

          completedMap.set(batch.batchIndex, batchLesson);
          pendingBatches.delete(batch.batchIndex);
          failedSet.delete(batch.batchIndex);

          // Always merge sorted by batchIndex so recovered batches slot back into exact slide order.
          const mergedLesson = mergeIndexedLessonBatches(
            Array.from(completedMap.entries()).map(([batchIndex, lesson]) => ({
              batchIndex,
              lesson,
            })),
            stableLessonId,
          );

          // Persist updated merged lesson & failed batch metadata into IndexedDB immediately.
          void updateLibraryLesson(stableLessonId, {
            lesson: mergedLesson,
            title: mergedLesson.lessonTitle,
            failedBatchMeta: buildFailedMeta(),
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
        void updateLibraryLesson(stableLessonId, {
          failedBatchMeta: buildFailedMeta(),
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
        if (existing) {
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

    const batches = createPageBatches(req.startPage, req.endPage, getBatchSizeForMode(req.mode));
    const firstBatch = batches[0];

    try {
      const pdfTotalPages =
        req.pageCount ?? (await getPdfPageCount(req.file).catch(() => req.endPage));

      setGenStatus({
        phase: "rendering",
        batchIndex: firstBatch.batchIndex,
        totalBatches: firstBatch.totalBatches,
        pageStart: firstBatch.pageStart,
        pageEnd: firstBatch.pageEnd,
        renderCurrent: 1,
        renderTotal: firstBatch.pageEnd - firstBatch.pageStart + 1,
        completedBatches: 0,
      });

      const batch1Lesson = await runSingleBatch(
        req,
        firstBatch,
        undefined,
        signal,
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
          });
        },
      );

      if (signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      const stableLessonId = fingerprint;
      const completedMap = new Map<number, LessonPlan>([[1, batch1Lesson]]);
      const initialLesson = mergeIndexedLessonBatches(
        [{ batchIndex: 1, lesson: batch1Lesson }],
        stableLessonId,
      );

      // Save Batch 1 immediately into IndexedDB and mark as active library lesson.
      const now = Date.now();
      activeLibraryIdRef.current = stableLessonId;
      saveActiveLibraryId(stableLessonId);
      cachedSourceReqRef.current = { ...req, pageCount: pdfTotalPages };

      await saveLibraryLesson({
        id: stableLessonId,
        fileName: req.file.name,
        title: initialLesson.lessonTitle,
        mode: req.mode,
        languagePref: req.languagePref,
        pageCount: pdfTotalPages,
        startPage: req.startPage,
        endPage: req.endPage,
        createdAt: now,
        lastOpenedAt: now,
        lesson: initialLesson,
        failedBatchMeta: null,
        completedModuleIds: [],
        activeModuleIndex: 0,
        quizAnswers: {},
        quizFinished: false,
      });
      void refreshLibrary();

      // Immediately enter Study Workspace after Batch 1 so the user can start learning right away.
      setGenStatus(null);
      setWs(freshState(initialLesson, false));
      setPhase("workspace");

      const remainingBatches = batches.slice(1);
      if (remainingBatches.length > 0) {
        const session: ActiveBatchSession = {
          req: { ...req, pageCount: pdfTotalPages },
          allBatches: batches,
          completedMap,
          failedBatchIndices: [],
          stableLessonId,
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
        onClear={phase === "workspace" ? clearAll : undefined}
      />
      {phase === "hydrating" && null}
      {phase === "upload" && (
        <UploadStudio
          error={error}
          libraryItems={libraryItems}
          onGenerate={(req) => void generate(req)}
          onDemo={startDemo}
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
          onDismissCacheNotice={() => setCacheNotice(null)}
        />
      )}
    </div>
  );
}
