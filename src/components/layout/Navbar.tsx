"use client";

import { BookOpenCheck, Eraser, FlaskConical, GraduationCap, Sparkles } from "lucide-react";
import type { LearningMode } from "@/types/lesson";
import {
  DEFAULT_STUDY_FONT_SIZE,
  STUDY_FONT_SIZES,
  type StudyFontSize,
} from "@/lib/storage";

export function Navbar({
  mode,
  isDemo,
  fontSize,
  onFontSizeChange,
  onClear,
}: {
  mode?: LearningMode;
  isDemo?: boolean;
  fontSize?: StudyFontSize;
  onFontSizeChange?: (next: StudyFontSize) => void;
  onClear?: () => void;
}) {
  const sizeIdx = fontSize ? STUDY_FONT_SIZES.indexOf(fontSize) : -1;
  const canDecrease = sizeIdx > 0;
  const canIncrease = sizeIdx >= 0 && sizeIdx < STUDY_FONT_SIZES.length - 1;

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-white/[0.07] bg-[#07080d]/80 px-4 shadow-[0_1px_0_rgba(255,255,255,0.03)] backdrop-blur-xl md:px-6">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-500 to-violet-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_14px_-2px_rgba(99,102,241,0.55)]">
            <GraduationCap size={17} className="text-white" strokeWidth={2} />
          </div>
          <span className="text-base font-semibold tracking-tight text-white">Lectra</span>
        </div>

        {(isDemo || mode) && <div className="hidden h-4 w-px bg-white/10 sm:block" />}

        {isDemo && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-300">
            <Sparkles size={11} />
            Demo
          </span>
        )}

        {mode && (
          <span className="hidden items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-300 sm:inline-flex">
            {mode === "exam_focus" ? (
              <>
                <BookOpenCheck size={12} className="text-sky-400" />
                Exam Focus
              </>
            ) : (
              <>
                <FlaskConical size={12} className="text-violet-400" />
                Deep Mastery
              </>
            )}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        {fontSize && onFontSizeChange && (
          <div
            role="group"
            aria-label="Lesson text size"
            className="flex items-center overflow-hidden rounded-xl border border-white/[0.09] bg-white/[0.035] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
          >
            <button
              type="button"
              onClick={() => canDecrease && onFontSizeChange(STUDY_FONT_SIZES[sizeIdx - 1])}
              disabled={!canDecrease}
              title="Decrease text size"
              aria-label="Decrease text size"
              className="px-2.5 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => onFontSizeChange(DEFAULT_STUDY_FONT_SIZE)}
              title={`Reset text size to ${DEFAULT_STUDY_FONT_SIZE}px`}
              className="border-x border-white/[0.08] px-2.5 py-1.5 font-mono text-[11px] font-medium text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
            >
              {fontSize}px
            </button>
            <button
              type="button"
              onClick={() => canIncrease && onFontSizeChange(STUDY_FONT_SIZES[sizeIdx + 1])}
              disabled={!canIncrease}
              title="Increase text size"
              aria-label="Increase text size"
              className="px-2.5 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
            >
              A+
            </button>
          </div>
        )}

        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
          >
            <Eraser size={13} />
            <span className="hidden sm:inline">New Upload / Clear</span>
            <span className="sm:hidden">Clear</span>
          </button>
        )}
      </div>
    </header>
  );
}
