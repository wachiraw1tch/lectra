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
  clearStoredWorkspace,
  DEFAULT_STUDY_FONT_SIZE,
  loadStoredWorkspace,
  loadStudyFontSize,
  saveStoredWorkspace,
  saveStudyFontSize,
  type StudyFontSize,
} from "@/lib/storage";
import {
  DEFAULT_LECTRA_THEME,
  loadLectraTheme,
  saveLectraTheme,
  type LectraTheme,
} from "@/lib/theme";
import { DEMO_LESSON } from "@/lib/demo/httpTcpLesson";
import { renderPdfRangeToImages } from "@/lib/pdf/renderSlides";
import {
  createPageBatches,
  getBatchSizeForMode,
  mergeIndexedLessonBatches,
} from "@/lib/lesson/mergeBatches";
import { Navbar } from "@/components/layout/Navbar";
import { GenerationLoader, type GenerationStatus } from "@/components/upload/GenerationLoader";
import { UploadStudio, type GenerateRequest } from "@/components/upload/UploadStudio";
import { StudyWorkspace } from "@/components/workspace/StudyWorkspace";

type Phase = "hydrating" | "upload" | "generating" | "workspace";

interface ActiveBatchSession {
  req: GenerateRequest;
  allBatches: BatchInfo[];
  completedMap: Map<number, LessonPlan>;
  failedBatchIndices: number[];
  stableLessonId: string;
}

const BACKGROUND_CONCURRENCY = 2;

const freshState = (lesson: LessonPlan, isDemo: boolean): StoredWorkspaceState => ({
  lesson,
  isDemo,
  view: "study",
  activeModuleIndex: 0,
  completedModuleIds: [],
  quizAnswers: {},
  quizFinished: false,
});

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof Error && err.name === "AbortError") return true;
  return false;
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>("hydrating");
  const [ws, setWs] = useState<StoredWorkspaceState | null>(null);
  const [error, setError] = useState<ApiErrorBody | null>(null);
  const [genStatus, setGenStatus] = useState<GenerationStatus | null>(null);
  const [bgStatus, setBgStatus] = useState<BackgroundBatchStatus | null>(null);
  const [fontSize, setFontSize] = useState<StudyFontSize>(DEFAULT_STUDY_FONT_SIZE);
  const [theme, setTheme] = useState<LectraTheme>(DEFAULT_LECTRA_THEME);
  const abortRef = useRef<AbortController | null>(null);
  const batchSessionRef = useRef<ActiveBatchSession | null>(null);

  // Hydrate from localStorage after mount (avoids SSR mismatch).
  useEffect(() => {
    const stored = loadStoredWorkspace();
    const savedFontSize = loadStudyFontSize();
    const savedTheme = loadLectraTheme();
    /* eslint-disable react-hooks/set-state-in-effect */
    setFontSize(savedFontSize);
    setTheme(savedTheme);
    if (stored) {
      setWs(stored);
      setPhase("workspace");
    } else {
      setPhase("upload");
    }
    /* eslint-enable react-hooks/set-state-in-effect */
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

  // Abort any in-flight generation on unmount.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Persist on every workspace change.
  useEffect(() => {
    if (ws) saveStoredWorkspace(ws);
  }, [ws]);

  const update = useCallback((fn: (s: StoredWorkspaceState) => StoredWorkspaceState) => {
    setWs((s) => (s ? fn(s) : s));
  }, []);

  const startDemo = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    batchSessionRef.current = null;
    setBgStatus(null);
    setError(null);
    setWs(freshState(DEMO_LESSON, true));
    setPhase("workspace");
  };

  const clearAll = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    batchSessionRef.current = null;
    clearStoredWorkspace();
    setWs(null);
    setError(null);
    setGenStatus(null);
    setBgStatus(null);
    setPhase("upload");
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
    const workerCount = Math.min(BACKGROUND_CONCURRENCY, queue.length);

    const worker = async () => {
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
          pendingBatches.delete(batch.batchIndex);
          failedSet.add(batch.batchIndex);
          console.warn(
            `[Lectra] Background batch ${batch.batchIndex}/${totalBatches} failed (recoverable):`,
            err,
          );
        }

        if (!signal.aborted) {
          setBgStatus(buildStatus());
        }
      }
    };

    void Promise.all(Array.from({ length: workerCount }, () => worker())).finally(() => {
      if (abortRef.current === controller) {
        abortRef.current = null;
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

  const generate = async (req: GenerateRequest) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    batchSessionRef.current = null;
    const { signal } = controller;

    setError(null);
    setBgStatus(null);
    setPhase("generating");

    const batches = createPageBatches(req.startPage, req.endPage, getBatchSizeForMode(req.mode));
    const firstBatch = batches[0];

    try {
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

      const stableLessonId = `lesson-${Date.now()}`;
      const completedMap = new Map<number, LessonPlan>([[1, batch1Lesson]]);
      const initialLesson = mergeIndexedLessonBatches(
        [{ batchIndex: 1, lesson: batch1Lesson }],
        stableLessonId,
      );

      // Immediately enter Study Workspace after Batch 1 so the user can start learning right away.
      setGenStatus(null);
      setWs(freshState(initialLesson, false));
      setPhase("workspace");

      const remainingBatches = batches.slice(1);
      if (remainingBatches.length > 0) {
        const session: ActiveBatchSession = {
          req,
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

  return (
    <div className="min-h-screen">
      <Navbar
        mode={phase === "workspace" ? ws?.lesson.mode : undefined}
        isDemo={phase === "workspace" ? ws?.isDemo : false}
        fontSize={phase === "workspace" ? fontSize : undefined}
        onFontSizeChange={phase === "workspace" ? handleFontSizeChange : undefined}
        theme={theme}
        onThemeChange={handleThemeChange}
        onClear={phase === "workspace" ? clearAll : undefined}
      />
      {phase === "hydrating" && null}
      {phase === "upload" && <UploadStudio error={error} onGenerate={generate} onDemo={startDemo} />}
      {phase === "generating" && genStatus && (
        <GenerationLoader status={genStatus} onCancel={cancelForegroundGeneration} />
      )}
      {phase === "workspace" && ws && (
        <StudyWorkspace
          state={ws}
          backgroundStatus={bgStatus}
          onChange={update}
          onCancelBackground={cancelBackgroundGeneration}
          onRetryFailedBatches={retryFailedBatches}
          onDismissBackgroundError={() => setBgStatus(null)}
        />
      )}
    </div>
  );
}
