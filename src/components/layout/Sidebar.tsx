"use client";

import { AlertTriangle, CheckCircle2, Circle, ListChecks, Loader2, X } from "lucide-react";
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
  onDismissBackgroundError?: () => void;
}) {
  const pct = Math.round((completed.length / lesson.modules.length) * 100);
  const isUpdating = Boolean(backgroundStatus && !backgroundStatus.error);
  const bgPct = backgroundStatus
    ? Math.round((backgroundStatus.completedBatches / Math.max(backgroundStatus.totalBatches, 1)) * 100)
    : 0;

  return (
    <aside className="w-full shrink-0 border-b border-white/10 bg-[#0c0d12] p-4 md:sticky md:top-14 md:h-[calc(100vh-3.5rem)] md:w-80 md:overflow-y-auto md:border-b-0 md:border-r md:p-5">
      <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-zinc-500">Lesson</div>
      <h2 className="text-lg font-semibold leading-snug text-white">
        {cleanMathText(lesson.lessonTitle)}
      </h2>
      <div className="mt-3.5">
        <div className="mb-1.5 flex justify-between text-xs text-zinc-500">
          <span>Progress</span>
          <span>
            {completed.length}/{lesson.modules.length}
            {isUpdating ? "+" : ""}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {isUpdating && backgroundStatus && (
        <div className="mt-3.5 rounded-xl border border-indigo-400/20 bg-indigo-500/[0.08] p-2.5">
          <div className="flex items-start gap-2">
            <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin text-indigo-300" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium leading-snug text-indigo-100">
                Loading slides {backgroundStatus.remainingPageStart}–{backgroundStatus.remainingPageEnd}{" "}
                (Batch {backgroundStatus.activeBatchIndex}/{backgroundStatus.totalBatches})…
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-indigo-400 transition-all duration-500"
                  style={{ width: `${Math.max(bgPct, 12)}%` }}
                />
              </div>
            </div>
            {onCancelBackground && (
              <button
                type="button"
                onClick={onCancelBackground}
                title="Stop loading remaining slides"
                aria-label="Cancel background loading"
                className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 transition hover:bg-white/10 hover:text-red-200"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {backgroundStatus?.error && (
        <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/[0.08] p-3 text-xs text-amber-100/90">
          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-300" />
          <span className="flex-1 leading-snug">{backgroundStatus.error}</span>
          {onDismissBackgroundError && (
            <button
              type="button"
              onClick={onDismissBackgroundError}
              aria-label="Dismiss notice"
              className="shrink-0 rounded p-0.5 text-amber-200/70 hover:bg-white/10 hover:text-amber-100"
            >
              <X size={12} />
            </button>
          )}
        </div>
      )}

      <nav className="mt-5 space-y-1">
        {lesson.modules.map((m, i) => {
          const done = completed.includes(m.id);
          const active = view === "study" && i === activeIndex;
          return (
            <button
              key={m.id}
              onClick={() => onSelectModule(i)}
              className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                active ? "bg-indigo-500/15 ring-1 ring-indigo-400/30" : "hover:bg-white/[0.05]"
              }`}
            >
              {done ? (
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />
              ) : (
                <Circle size={16} className="mt-0.5 shrink-0 text-zinc-600" />
              )}
              <span className="min-w-0">
                <span className={`block text-base font-medium leading-snug ${active ? "text-white" : "text-zinc-200"}`}>
                  {cleanMathText(m.title)}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-500">
                  {m.sourceSlides.length > 0
                    ? `Slides ${m.sourceSlides[0]}${
                        m.sourceSlides.length > 1
                          ? `–${m.sourceSlides[m.sourceSlides.length - 1]}`
                          : ""
                      } · `
                    : ""}
                  {m.estimatedMinutes} min
                </span>
              </span>
            </button>
          );
        })}

        <button
          onClick={onSelectQuiz}
          disabled={lesson.quizzes.length === 0 || isUpdating}
          className={`mt-2 flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
            view === "quiz"
              ? "border-violet-400/40 bg-violet-500/15"
              : "border-white/10 hover:bg-white/[0.05] disabled:hover:bg-transparent"
          }`}
        >
          {isUpdating ? (
            <Loader2 size={16} className="shrink-0 animate-spin text-violet-300" />
          ) : (
            <ListChecks size={16} className="shrink-0 text-violet-300" />
          )}
          <span className="flex-1 text-base font-medium text-zinc-200">
            {isUpdating ? "Quiz (updating...)" : "Active Recall Quiz"}
          </span>
          {!isUpdating && quizScore && (
            <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-xs font-medium text-violet-200">
              {quizScore.correct}/{quizScore.total}
            </span>
          )}
        </button>
      </nav>
    </aside>
  );
}
