"use client";

import { motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Clock,
  ListChecks,
  Loader2,
  Presentation,
  RotateCcw,
  X,
} from "lucide-react";
import type { BackgroundBatchStatus, LessonPlan, WorkspaceView } from "@/types/lesson";
import { cleanMathText } from "@/components/ui/RichText";

export function Sidebar({
  lesson,
  view,
  activeIndex,
  completed,
  quizScore,
  backgroundStatus,
  onSelectModule,
  onSelectQuiz,
  onCancelBackground,
  onRetryFailedBatches,
  onDismissBackgroundError,
}: {
  lesson: LessonPlan;
  view: WorkspaceView;
  activeIndex: number;
  completed: string[];
  quizScore: { correct: number; total: number } | null;
  backgroundStatus?: BackgroundBatchStatus | null;
  onSelectModule: (i: number) => void;
  onSelectQuiz: () => void;
  onCancelBackground?: () => void;
  onRetryFailedBatches?: () => void;
  onDismissBackgroundError?: () => void;
}) {
  const pct = Math.round((completed.length / Math.max(lesson.modules.length, 1)) * 100);
  const isUpdating = Boolean(backgroundStatus && !backgroundStatus.error);
  const bgPct = backgroundStatus
    ? Math.round(
        (backgroundStatus.completedBatches / Math.max(backgroundStatus.totalBatches, 1)) * 100,
      )
    : 0;

  return (
    <aside
      className="flex w-full shrink-0 flex-col border-b border-[var(--border-subtle)] transition-colors print:hidden md:sticky md:top-14 md:h-[calc(100vh-3.5rem)] md:w-80 md:border-b-0 md:border-r"
      style={{ backgroundColor: "var(--bg-sidebar)" }}
    >
      {/* Top deck header + progress */}
      <div className="border-b border-[var(--border-subtle)] p-5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Lesson Outline
          </span>
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
            {pct}%
          </span>
        </div>

        <h2 className="mt-2 text-lg font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
          {cleanMathText(lesson.lessonTitle)}
        </h2>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Modules completed</span>
            <span className="font-mono font-medium text-[var(--text-primary)]">
              {completed.length}/{lesson.modules.length}
              {isUpdating ? "+" : ""}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-progress-track)]">
            <motion.div
              className="h-full rounded-full"
              style={{
                background: pct === 100 ? "var(--progress-fill-complete)" : "var(--progress-fill)",
              }}
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.4, ease: "easeOut" }}
            />
          </div>
        </div>

        {isUpdating && backgroundStatus && (
          <div
            className="mt-4 rounded-xl border p-3"
            style={{
              borderColor: "var(--accent-border)",
              backgroundColor: "var(--accent-soft)",
            }}
          >
            <div className="flex items-start gap-2.5">
              <Loader2
                size={14}
                className="mt-0.5 shrink-0 animate-spin"
                style={{ color: "var(--accent)" }}
              />
              <div className="min-w-0 flex-1">
                <div
                  className="text-xs font-medium leading-snug"
                  style={{ color: "var(--accent-ink)" }}
                >
                  Loading slides {backgroundStatus.remainingPageStart}–
                  {backgroundStatus.remainingPageEnd} (Batch {backgroundStatus.activeBatchIndex}/
                  {backgroundStatus.totalBatches})…
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--bg-progress-track)]">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: "var(--progress-fill)" }}
                    initial={false}
                    animate={{ width: `${Math.max(bgPct, 12)}%` }}
                    transition={{ duration: 0.45, ease: "easeOut" }}
                  />
                </div>
              </div>
              {onCancelBackground && (
                <button
                  type="button"
                  onClick={onCancelBackground}
                  title="Stop loading remaining slides"
                  aria-label="Cancel background loading"
                  className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-ink)]"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}

        {backgroundStatus?.error && (
          <div
            className="mt-4 rounded-xl border p-3 text-xs"
            style={{
              borderColor: "var(--warning-border)",
              backgroundColor: "var(--warning-soft)",
              color: "var(--warning-ink)",
            }}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                size={14}
                className="mt-0.5 shrink-0"
                style={{ color: "var(--warning)" }}
              />
              <span className="flex-1 leading-snug">{backgroundStatus.error}</span>
              {onDismissBackgroundError && (
                <button
                  type="button"
                  onClick={onDismissBackgroundError}
                  aria-label="Dismiss notice"
                  className="shrink-0 rounded-md p-0.5 opacity-75 transition hover:opacity-100"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            {onRetryFailedBatches && Boolean(backgroundStatus.failedBatches) && (
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  onClick={onRetryFailedBatches}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-semibold transition hover:brightness-95 active:scale-[0.97]"
                  style={{
                    backgroundColor: "var(--warning-cta-bg)",
                    color: "var(--warning-cta-text)",
                  }}
                >
                  <RotateCcw size={11} />
                  Retry failed
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scrollable module list */}
      <nav aria-label="Lesson modules" className="flex-1 space-y-1 overflow-y-auto p-3">
        {lesson.modules.map((m, i) => {
          const done = completed.includes(m.id);
          const active = view === "study" && i === activeIndex;
          const slidesText =
            m.sourceSlides.length > 0
              ? `Slide${m.sourceSlides.length > 1 ? "s" : ""} ${m.sourceSlides[0]}${
                  m.sourceSlides.length > 1
                    ? `–${m.sourceSlides[m.sourceSlides.length - 1]}`
                    : ""
                }`
              : null;

          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectModule(i)}
              className={`group relative flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left outline-none transition ${
                active
                  ? "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                  : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)]"
              }`}
              style={active ? { boxShadow: "var(--shadow-card)" } : undefined}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active-indicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute bottom-2.5 left-0 top-2.5 w-[3px] rounded-r-full"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}

              <span
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold transition"
                style={
                  done
                    ? {
                        borderColor: "var(--success-border)",
                        backgroundColor: "var(--success-soft)",
                        color: "var(--success)",
                      }
                    : active
                      ? {
                          borderColor: "var(--accent-border-strong)",
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent-ink)",
                        }
                      : {
                          borderColor: "var(--border-strong)",
                          backgroundColor: "var(--bg-card)",
                          color: "var(--text-muted)",
                        }
                }
              >
                {done ? <Check size={13} strokeWidth={2.5} /> : i + 1}
              </span>

              <span className="min-w-0 flex-1">
                <span
                  className={`line-clamp-2 block text-base leading-snug transition ${
                    active
                      ? "font-semibold text-[var(--text-primary)]"
                      : "font-medium text-[var(--text-primary)] opacity-85 group-hover:opacity-100"
                  }`}
                >
                  {cleanMathText(m.title)}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[var(--text-muted)]">
                  {slidesText && (
                    <span className="inline-flex items-center gap-1">
                      <Presentation size={11} />
                      {slidesText}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Clock size={11} />
                    {m.estimatedMinutes} min
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Distinct Active Recall Quiz footer button */}
      <div
        className="border-t border-[var(--border-subtle)] p-3.5"
        style={{ backgroundColor: "var(--bg-sidebar-footer)" }}
      >
        <button
          type="button"
          onClick={onSelectQuiz}
          disabled={lesson.quizzes.length === 0 || isUpdating}
          className="group flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-55"
          style={
            view === "quiz"
              ? {
                  borderColor: "var(--accent-border-strong)",
                  backgroundColor: "var(--accent-soft)",
                  boxShadow: "var(--shadow-card)",
                }
              : {
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-card)",
                  boxShadow: "var(--shadow-control)",
                }
          }
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition"
            style={
              view === "quiz"
                ? {
                    borderColor: "var(--accent-border-strong)",
                    backgroundColor: "var(--accent)",
                    color: "var(--text-on-accent)",
                  }
                : {
                    borderColor: "var(--accent-border)",
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }
            }
          >
            {isUpdating ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <ListChecks size={17} />
            )}
          </span>

          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold leading-tight text-[var(--text-primary)]">
              {isUpdating ? "Quiz (updating...)" : "Active Recall Quiz"}
            </span>
            <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">
              {isUpdating
                ? "Unlocks when all batches finish"
                : `${lesson.quizzes.length} conceptual question${lesson.quizzes.length === 1 ? "" : "s"}`}
            </span>
          </span>

          {!isUpdating && quizScore ? (
            <span
              className="rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold"
              style={{
                borderColor: "var(--accent-border)",
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent-ink)",
              }}
            >
              {quizScore.correct}/{quizScore.total}
            </span>
          ) : (
            !isUpdating && (
              <ChevronRight
                size={16}
                className="shrink-0 text-[var(--text-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
              />
            )
          )}
        </button>
      </div>
    </aside>
  );
}
