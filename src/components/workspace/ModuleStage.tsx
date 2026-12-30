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
      <header data-lectra-ignore-selection="true" className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="study-badge inline-flex items-center rounded-full border px-3 py-0.5 font-mono font-semibold uppercase tracking-wider"
            style={{
              borderColor: "var(--accent-border)",
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent-ink)",
            }}
          >
            Module {index + 1} / {total}
            {isUpdating ? "+" : ""}
          </span>
          {slideRange && (
            <span className="study-badge inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-0.5 text-[var(--text-secondary)]">
              <Presentation size={14} className="text-[var(--text-muted)]" />
              {slideRange}
            </span>
          )}
          <span className="study-badge inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-0.5 text-[var(--text-secondary)]">
            <Clock size={14} className="text-[var(--text-muted)]" />
            ~{module.estimatedMinutes} min
          </span>
        </div>

        <h1 className="study-title font-bold tracking-tight text-[var(--text-primary)]">
          {cleanMathText(module.title)}
        </h1>
      </header>

      {/* Interactive Visualizer (omitted gracefully if malformed diagram was stripped) */}
      {module.visual && (
        <div data-lectra-ignore-selection="true">
          <VisualRenderer spec={module.visual} />
        </div>
      )}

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
      <footer
        data-lectra-ignore-selection="true"
        className="lectra-card flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-card)] px-5 py-4 print:hidden"
      >
        <button
          type="button"
          onClick={onPrev}
          disabled={index === 0}
          title="Previous module (←)"
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-5 py-3 text-base font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-[var(--border-subtle)] disabled:hover:bg-[var(--bg-control)]"
        >
          <ArrowLeft size={17} />
          Previous
        </button>

        <div className="hidden flex-col items-center gap-1.5 sm:flex">
          <span className="font-mono text-xs uppercase tracking-widest text-[var(--text-muted)]">
            Module {index + 1} of {total}
            {isUpdating ? "+" : ""}
          </span>
          <div
            aria-label="Keyboard shortcuts"
            className="hidden items-center gap-2 text-[11px] text-[var(--text-muted)] lg:flex"
          >
            <span className="inline-flex items-center gap-1">
              <kbd className="lectra-kbd">←</kbd>
              <kbd className="lectra-kbd">→</kbd>
              <span>Module</span>
            </span>
            <span aria-hidden className="opacity-45">
              ·
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="lectra-kbd">F</kbd>
              <span>Focus</span>
            </span>
            <span aria-hidden className="opacity-45">
              ·
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="lectra-kbd">Space</kbd>
              <span>Play</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onComplete}
          title={last ? undefined : "Complete & next module (→)"}
          className="lectra-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-base font-semibold transition active:scale-[0.99]"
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
