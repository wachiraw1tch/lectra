"use client";

import { Eraser, GraduationCap } from "lucide-react";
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
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-[#09090b]/80 px-4 backdrop-blur md:px-6">
      <div className="flex items-center gap-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500">
          <GraduationCap size={16} className="text-white" />
        </div>
        <span className="text-[15px] font-semibold tracking-tight text-white">Lectra</span>
        {isDemo && (
          <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
            Demo
          </span>
        )}
        {mode && (
          <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-xs text-zinc-400 sm:inline">
            {mode === "exam_focus" ? "Exam Focus" : "Deep Mastery"}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        {fontSize && onFontSizeChange && (
          <div
            role="group"
            aria-label="Lesson text size"
            className="flex items-center overflow-hidden rounded-lg border border-white/10 bg-white/[0.04]"
          >
            <button
              type="button"
              onClick={() => canDecrease && onFontSizeChange(STUDY_FONT_SIZES[sizeIdx - 1])}
              disabled={!canDecrease}
              title="Decrease text size"
              aria-label="Decrease text size"
              className="px-2.5 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => onFontSizeChange(DEFAULT_STUDY_FONT_SIZE)}
              title={`Reset text size to ${DEFAULT_STUDY_FONT_SIZE}px`}
              className="border-x border-white/10 px-2 py-1.5 font-mono text-[11px] text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-200"
            >
              {fontSize}px
            </button>
            <button
              type="button"
              onClick={() => canIncrease && onFontSizeChange(STUDY_FONT_SIZES[sizeIdx + 1])}
              disabled={!canIncrease}
              title="Increase text size"
              aria-label="Increase text size"
              className="px-2.5 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
            >
              A+
            </button>
          </div>
        )}

        {onClear && (
          <button
            onClick={onClear}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10"
          >
            <Eraser size={13} /> New Upload / Clear
          </button>
        )}
      </div>
    </header>
  );
}
