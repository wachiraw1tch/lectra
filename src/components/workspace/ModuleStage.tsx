"use client";

import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  ListChecks,
  Loader2,
  Presentation,
} from "lucide-react";
import type { LessonModule } from "@/types/lesson";
import { VisualRenderer } from "@/components/visuals/registry";
import { cleanMathText } from "@/components/ui/RichText";
import { CommonPitfallsCard, CoreCard, ExtraCard, WorkedExampleCard } from "./ContentCards";
import { SideQuestDrawer } from "./SideQuestDrawer";

export function ModuleStage({
  module,
  index,
  total,
  hasQuiz,
  isUpdating,
  onPrev,
  onComplete,
}: {
  module: LessonModule;
  index: number;
  total: number;
  hasQuiz: boolean;
  isUpdating?: boolean;
  onPrev: () => void;
  onComplete: () => void;
}) {
  const last = index === total - 1;
  const slideRange =
    module.sourceSlides.length > 0
      ? module.sourceSlides.length === 1
        ? `Slide ${module.sourceSlides[0]}`
        : `Slides ${module.sourceSlides[0]}–${module.sourceSlides[module.sourceSlides.length - 1]}`
      : null;

  return (
    <motion.div
      key={module.id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: "easeOut" }}
      className="w-full space-y-7"
    >
      {/* Module Title Header */}
      <header className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="study-badge inline-flex items-center rounded-full border border-indigo-400/30 bg-indigo-500/12 px-3 py-0.5 font-mono font-semibold uppercase tracking-wider text-indigo-200">
            Module {index + 1} / {total}
            {isUpdating ? "+" : ""}
          </span>
          {slideRange && (
            <span className="study-badge inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-0.5 text-zinc-400">
              <Presentation size={14} className="text-zinc-500" />
              {slideRange}
            </span>
          )}
          <span className="study-badge inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-0.5 text-zinc-400">
            <Clock size={14} className="text-zinc-500" />
            ~{module.estimatedMinutes} min
          </span>
        </div>

        <h1 className="study-title font-bold tracking-tight text-white">
          {cleanMathText(module.title)}
        </h1>
      </header>

      {/* Interactive Visualizer */}
      <VisualRenderer spec={module.visual} />

      {/* 2-Column Core + Deep Dive */}
      <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
        <CoreCard module={module} />
        <ExtraCard module={module} />
      </div>

      {/* Full-Width Worked Example Stepper */}
      {module.workedExample && <WorkedExampleCard example={module.workedExample} />}

      {/* Full-Width Common Pitfalls */}
      {module.commonPitfalls && module.commonPitfalls.length > 0 && (
        <CommonPitfallsCard pitfalls={module.commonPitfalls} />
      )}

      {/* Expandable Prerequisite Side-Quest */}
      {module.sideQuest && <SideQuestDrawer sideQuest={module.sideQuest} />}

      {/* Footer Navigation Bar */}
      <footer className="lectra-card flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] px-5 py-4">
        <button
          type="button"
          onClick={onPrev}
          disabled={index === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-5 py-3 text-base font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-white/[0.1] disabled:hover:bg-white/[0.03]"
        >
          <ArrowLeft size={17} />
          Previous
        </button>

        <span className="hidden font-mono text-xs uppercase tracking-widest text-zinc-500 sm:inline">
          Module {index + 1} of {total}
          {isUpdating ? "+" : ""}
        </span>

        <button
          type="button"
          onClick={onComplete}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500 px-6 py-3 text-base font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_20px_-6px_rgba(99,102,241,0.55)] transition hover:brightness-110 active:scale-[0.99]"
        >
          {last ? (
            isUpdating ? (
              <>
                <Loader2 size={17} className="animate-spin" />
                Mark complete (loading more…)
              </>
            ) : hasQuiz ? (
              <>
                <ListChecks size={17} />
                Complete &amp; start quiz
              </>
            ) : (
              <>
                <Check size={17} />
                Complete lesson
              </>
            )
          ) : (
            <>
              Complete &amp; next
              <ArrowRight size={17} />
            </>
          )}
        </button>
      </footer>
    </motion.div>
  );
}
