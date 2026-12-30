"use client";

import { useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BookOpen, RotateCcw, UploadCloud, X, Zap } from "lucide-react";
import type {
  BackgroundBatchStatus,
  QuizAnswerState,
  StoredWorkspaceState,
} from "@/types/lesson";
import { markQuestionAsMastered, recordQuestionAttempt } from "@/lib/storage/lessonDb";
import { Sidebar } from "@/components/layout/Sidebar";
import { ModuleStage } from "./ModuleStage";
import { PipelineTelemetry } from "./PipelineTelemetry";
import { SelectionTutorPopover } from "./SelectionTutorPopover";
import { QuizWorkspace } from "@/components/quiz/QuizWorkspace";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { RichText } from "@/components/ui/RichText";

export interface CacheNotice {
  fromUpload: boolean;
  fileName?: string;
}

export function StudyWorkspace({
  state,
  focusMode = false,
  backgroundStatus,
  cacheNotice,
  onChange,
  onCancelBackground,
  onRetryFailedBatches,
  onDismissBackgroundError,
  onRegenerate,
  onReupload,
  onDismissCacheNotice,
}: {
  state: StoredWorkspaceState;
  focusMode?: boolean;
  backgroundStatus?: BackgroundBatchStatus | null;
  cacheNotice?: CacheNotice | null;
  onChange: (updater: (s: StoredWorkspaceState) => StoredWorkspaceState) => void;
  onCancelBackground?: () => void;
  onRetryFailedBatches?: () => void;
  onDismissBackgroundError?: () => void;
  onRegenerate?: () => void;
  onReupload?: () => void;
  onDismissCacheNotice?: () => void;
}) {
  const { lesson, view, activeModuleIndex, completedModuleIds, quizAnswers, quizFinished } = state;
  const readingAreaRef = useRef<HTMLDivElement>(null);
  const currentModule = lesson.modules[activeModuleIndex] ?? lesson.modules[0];
  const hasQuiz = lesson.quizzes.length > 0;
  const isUpdating = Boolean(backgroundStatus && !backgroundStatus.error);
  const answeredCount = lesson.quizzes.filter((q) => quizAnswers[q.id]).length;
  const quizScore =
    hasQuiz && (quizFinished || answeredCount > 0)
      ? {
          correct: lesson.quizzes.filter((q) => quizAnswers[q.id]?.correct).length,
          total: lesson.quizzes.length,
        }
      : null;

  const progressRatio = Math.min(
    1,
    Math.max(0, completedModuleIds.length / Math.max(lesson.modules.length, 1)),
  );

  const scrollTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  const complete = () => {
    onChange((s) => {
      const done = s.completedModuleIds.includes(currentModule.id)
        ? s.completedModuleIds
        : [...s.completedModuleIds, currentModule.id];
      const last = s.activeModuleIndex >= s.lesson.modules.length - 1;
      if (last && !isUpdating && s.lesson.quizzes.length > 0) {
        return { ...s, completedModuleIds: done, view: "quiz" };
      }
      return {
        ...s,
        completedModuleIds: done,
        activeModuleIndex: last ? s.activeModuleIndex : s.activeModuleIndex + 1,
      };
    });
    if (!isUpdating || activeModuleIndex < lesson.modules.length - 1) {
      scrollTop();
    }
  };

  return (
    <div className="flex w-full flex-col md:flex-row">
      {/* 2px Warm Terracotta Reading Progress Hairline pinned along the top viewport edge */}
      <div
        role="progressbar"
        aria-label="Lesson completion progress"
        aria-valuenow={Math.round(progressRatio * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-transparent print:hidden"
      >
        <motion.div
          className="h-full origin-left"
          style={{ background: "var(--progress-fill)" }}
          initial={false}
          animate={{ scaleX: progressRatio }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        />
      </div>

      {!focusMode && (
        <Sidebar
          lesson={lesson}
          view={view}
          activeIndex={activeModuleIndex}
          completed={completedModuleIds}
          quizScore={quizScore}
          backgroundStatus={backgroundStatus}
          onSelectModule={(i) => {
            onChange((s) => ({ ...s, view: "study", activeModuleIndex: i }));
            scrollTop();
          }}
          onSelectQuiz={() => {
            if (isUpdating) return;
            onChange((s) => ({ ...s, view: "quiz" }));
            scrollTop();
          }}
          onCancelBackground={onCancelBackground}
          onRetryFailedBatches={onRetryFailedBatches}
          onDismissBackgroundError={onDismissBackgroundError}
        />
      )}

      <main className="min-w-0 flex-1 py-6 print:py-0 md:py-9">
        <div
          className={`w-full transition-[max-width] duration-200 print:max-w-none print:px-0 ${
            focusMode
              ? "mx-auto max-w-4xl px-6 lg:px-8"
              : "max-w-none px-6 lg:px-10 xl:px-12"
          }`}
        >
          {/* Incomplete Cached Lesson Warning Banner (shown when interrupted mid-background-load) */}
          {!state.isDemo &&
            !isUpdating &&
            state.completeness &&
            !state.completeness.isComplete && (
              <div
                role="alert"
                className="lectra-no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs print:hidden sm:text-sm"
                style={{
                  borderColor: "var(--warning-border)",
                  backgroundColor: "var(--warning-soft)",
                  color: "var(--warning-ink)",
                }}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                  <span
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border bg-[var(--bg-card)] sm:mt-0"
                    style={{
                      borderColor: "var(--warning-border)",
                      color: "var(--warning)",
                    }}
                  >
                    <AlertTriangle size={14} />
                  </span>
                  <div className="min-w-0 leading-relaxed">
                    <span className="font-semibold">
                      บทเรียนนี้ยังโหลดไม่ครบ (โหลดได้ {state.completeness.loadedSlidesCount}/
                      {state.completeness.expectedSlidesCount} หน้า)
                    </span>{" "}
                    <span className="text-[var(--text-secondary)]">
                      เนื่องจากการโหลดถูกขัดจังหวะ — กดอัปโหลดไฟล์เดิมเพื่อสร้างใหม่
                    </span>
                  </div>
                </div>

                {onRegenerate ? (
                  <button
                    type="button"
                    onClick={onRegenerate}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition hover:brightness-95"
                    style={{
                      backgroundColor: "var(--warning-cta-bg)",
                      color: "var(--warning-cta-text)",
                    }}
                  >
                    <RotateCcw size={12} />
                    สร้างใหม่ทันที
                  </button>
                ) : onReupload ? (
                  <button
                    type="button"
                    onClick={onReupload}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition hover:brightness-95"
                    style={{
                      backgroundColor: "var(--warning-cta-bg)",
                      color: "var(--warning-cta-text)",
                    }}
                  >
                    <UploadCloud size={12} />
                    อัปโหลดไฟล์เดิม
                  </button>
                ) : null}
              </div>
            )}

          {/* Subtle Local Cache Hit Banner + Optional Regenerate Action */}
          <AnimatePresence>
            {cacheNotice && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="lectra-no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs print:hidden sm:text-sm"
                style={{
                  borderColor: "var(--success-border)",
                  backgroundColor: "var(--success-soft)",
                  color: "var(--success-ink)",
                }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border bg-[var(--bg-card)]"
                    style={{
                      borderColor: "var(--success-border)",
                      color: "var(--success)",
                    }}
                  >
                    <Zap size={13} />
                  </span>
                  <span className="font-semibold">Loaded from local cache</span>
                  <span className="hidden text-[var(--text-secondary)] sm:inline">
                    · Instant load, no API call
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {onRegenerate && (
                    <button
                      type="button"
                      onClick={onRegenerate}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border-strong)] hover:text-[var(--accent-ink)]"
                      style={{ boxShadow: "var(--shadow-control)" }}
                    >
                      <RotateCcw size={12} />
                      Regenerate
                    </button>
                  )}
                  {onDismissCacheNotice && (
                    <button
                      type="button"
                      onClick={onDismissCacheNotice}
                      aria-label="Dismiss cache notice"
                      className="rounded-lg p-1 opacity-70 transition hover:bg-[var(--bg-card)] hover:opacity-100"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {view === "study" ? (
            <>
              <div ref={readingAreaRef}>
                {activeModuleIndex === 0 && lesson.overview && (
                  <div className="lectra-card lectra-print-avoid relative mb-7 w-full overflow-hidden rounded-2xl border border-[var(--border-card)] p-5 pl-6 lg:p-6 lg:pl-7">
                    <span
                      aria-hidden
                      className="absolute bottom-0 left-0 top-0 w-1"
                      style={{ background: "var(--accent)" }}
                    />
                    <div
                      className="study-badge mb-2 inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.12em]"
                      style={{ color: "var(--accent-ink)" }}
                    >
                      <BookOpen size={14} style={{ color: "var(--accent)" }} />
                      ภาพรวมบทเรียน / Lesson Overview
                    </div>
                    <RichText text={lesson.overview} />
                  </div>
                )}
                <ModuleStage
                  module={currentModule}
                  index={activeModuleIndex}
                  total={lesson.modules.length}
                  hasQuiz={hasQuiz}
                  isUpdating={isUpdating}
                  onPrev={() => {
                    onChange((s) => ({
                      ...s,
                      activeModuleIndex: Math.max(0, s.activeModuleIndex - 1),
                    }));
                    scrollTop();
                  }}
                  onComplete={complete}
                />
              </div>
              <ErrorBoundary
                resetKey={currentModule.id}
                compact
                fallbackTitle="Micro-tutor hit a display error"
              >
                <SelectionTutorPopover
                  key={currentModule.id}
                  containerRef={readingAreaRef}
                  module={currentModule}
                  lessonTitle={lesson.lessonTitle}
                />
              </ErrorBoundary>
            </>
          ) : (
            <QuizWorkspace
              lesson={lesson}
              answers={quizAnswers}
              finished={quizFinished}
              quizStats={state.quizStats}
              onAnswer={(id: string, a: QuizAnswerState) =>
                onChange((s) => ({
                  ...s,
                  quizAnswers: { ...s.quizAnswers, [id]: a },
                  quizStats: recordQuestionAttempt(s.quizStats, id, a.correct),
                }))
              }
              onDrillAnswer={(id: string, correct: boolean) =>
                onChange((s) => {
                  // Seed legacy missed answer (recorded before quizStats existed) so it still needs 2 correct to clear.
                  let baseStats = s.quizStats;
                  if (!baseStats?.[id] && s.quizAnswers[id] && !s.quizAnswers[id].correct) {
                    baseStats = {
                      ...(baseStats ?? {}),
                      [id]: {
                        questionId: id,
                        attempts: 1,
                        wrongCount: 1,
                        lastWrongAt: Date.now(),
                        consecutiveCorrectSinceWrong: 0,
                        mastered: false,
                      },
                    };
                  }
                  return {
                    ...s,
                    quizStats: recordQuestionAttempt(baseStats, id, correct),
                  };
                })
              }
              onMarkMastered={(id: string) =>
                onChange((s) => ({
                  ...s,
                  quizStats: markQuestionAsMastered(s.quizStats, id),
                }))
              }
              onFinish={() => {
                onChange((s) => ({ ...s, quizFinished: true }));
                scrollTop();
              }}
              onRetake={() => onChange((s) => ({ ...s, quizAnswers: {}, quizFinished: false }))}
              onReviewModule={(i) => {
                onChange((s) => ({ ...s, view: "study", activeModuleIndex: i }));
                scrollTop();
              }}
              onBackToModules={() => onChange((s) => ({ ...s, view: "study" }))}
            />
          )}
        </div>
      </main>
      <PipelineTelemetry telemetry={state.telemetry} isUpdating={isUpdating} />
    </div>
  );
}
