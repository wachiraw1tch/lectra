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
    <aside className="flex w-full shrink-0 flex-col border-b border-white/[0.07] bg-[#0b0c12]/95 md:sticky md:top-14 md:h-[calc(100vh-3.5rem)] md:w-80 md:border-b-0 md:border-r">
      {/* Top deck header + progress */}
      <div className="border-b border-white/[0.06] p-5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            Lesson Outline
          </span>
          <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-300">
            {pct}%
          </span>
        </div>

        <h2 className="mt-2 text-lg font-semibold leading-snug tracking-tight text-white">
          {cleanMathText(lesson.lessonTitle)}
        </h2>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs text-zinc-400">
            <span>Modules completed</span>
            <span className="font-mono text-zinc-300">
              {completed.length}/{lesson.modules.length}
              {isUpdating ? "+" : ""}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.1] shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-400"
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.4, ease: "easeOut" }}
            />
          </div>
        </div>

        {isUpdating && backgroundStatus && (
          <div className="mt-4 rounded-xl border border-indigo-400/20 bg-indigo-500/[0.07] p-3">
            <div className="flex items-start gap-2.5">
              <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin text-indigo-300" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium leading-snug text-indigo-100">
                  Loading slides {backgroundStatus.remainingPageStart}–
                  {backgroundStatus.remainingPageEnd} (Batch {backgroundStatus.activeBatchIndex}/
                  {backgroundStatus.totalBatches})…
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-violet-400"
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
                  className="shrink-0 rounded-md border border-white/10 px-2 py-0.5 text-[11px] font-medium text-zinc-400 transition hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-200"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}

        {backgroundStatus?.error && (
          <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/[0.1] p-3 text-xs text-amber-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-300" />
              <span className="flex-1 leading-snug">{backgroundStatus.error}</span>
              {onDismissBackgroundError && (
                <button
                  type="button"
                  onClick={onDismissBackgroundError}
                  aria-label="Dismiss notice"
                  className="shrink-0 rounded-md p-0.5 text-amber-200/70 transition hover:bg-white/10 hover:text-amber-100"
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-semibold text-amber-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] transition hover:bg-amber-300 active:scale-[0.97]"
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
      <nav aria-label="Lesson modules" className="flex-1 space-y-0.5 overflow-y-auto p-3">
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
              className={`group relative flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-indigo-400/40 ${
                active
                  ? "bg-white/[0.07] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                  : "text-zinc-300 hover:bg-white/[0.035]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active-indicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-gradient-to-b from-indigo-300 to-violet-400 shadow-[0_0_10px_rgba(129,140,248,0.7)]"
                />
              )}

              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold transition ${
                  done
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                    : active
                      ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
                      : "border-white/10 bg-white/[0.03] text-zinc-500 group-hover:border-white/20 group-hover:text-zinc-300"
                }`}
              >
                {done ? <Check size={13} strokeWidth={2.5} /> : i + 1}
              </span>

              <span className="min-w-0 flex-1">
                <span
                  className={`line-clamp-2 block text-base font-medium leading-snug transition ${
                    active ? "text-white" : "text-zinc-200 group-hover:text-white"
                  }`}
                >
                  {cleanMathText(m.title)}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-zinc-500">
                  {slidesText && (
                    <span className="inline-flex items-center gap-1">
                      <Presentation size={11} className="text-zinc-600" />
                      {slidesText}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Clock size={11} className="text-zinc-600" />
                    {m.estimatedMinutes} min
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Distinct Active Recall Quiz footer button */}
      <div className="border-t border-white/[0.06] bg-[#090a10]/80 p-3.5">
        <button
          type="button"
          onClick={onSelectQuiz}
          disabled={lesson.quizzes.length === 0 || isUpdating}
          className={`group flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-55 ${
            view === "quiz"
              ? "border-violet-400/45 bg-gradient-to-r from-violet-500/20 to-indigo-500/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
              : "border-white/[0.09] bg-white/[0.03] hover:border-violet-400/35 hover:bg-violet-500/[0.08] disabled:hover:border-white/[0.09] disabled:hover:bg-white/[0.03]"
          }`}
        >
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
              view === "quiz"
                ? "border-violet-400/40 bg-violet-500/25 text-violet-200"
                : "border-violet-400/20 bg-violet-500/10 text-violet-300 group-hover:border-violet-400/40"
            }`}
          >
            {isUpdating ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <ListChecks size={17} />
            )}
          </span>

          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold leading-tight text-white">
              {isUpdating ? "Quiz (updating...)" : "Active Recall Quiz"}
            </span>
            <span className="mt-0.5 block text-xs text-zinc-400">
              {isUpdating
                ? "Unlocks when all batches finish"
                : `${lesson.quizzes.length} conceptual question${lesson.quizzes.length === 1 ? "" : "s"}`}
            </span>
          </span>

          {!isUpdating && quizScore ? (
            <span className="rounded-full border border-violet-400/30 bg-violet-500/20 px-2.5 py-0.5 font-mono text-xs font-semibold text-violet-100">
              {quizScore.correct}/{quizScore.total}
            </span>
          ) : (
            !isUpdating && (
              <ChevronRight
                size={16}
                className="shrink-0 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-violet-300"
              />
            )
          )}
        </button>
      </div>
    </aside>
  );
}
