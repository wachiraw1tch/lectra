"use client";

import {
  BookOpen,
  BookOpenCheck,
  Eraser,
  FlaskConical,
  GraduationCap,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Sparkles,
} from "lucide-react";
import type { LearningMode } from "@/types/lesson";
import {
  DEFAULT_STUDY_FONT_SIZE,
  STUDY_FONT_SIZES,
  type StudyFontSize,
} from "@/lib/storage";
import type { LectraTheme } from "@/lib/theme";

export function Navbar({
  mode,
  isDemo,
  fontSize,
  onFontSizeChange,
  theme,
  onThemeChange,
  focusMode,
  onToggleFocusMode,
  onPrint,
  onClear,
}: {
  mode?: LearningMode;
  isDemo?: boolean;
  fontSize?: StudyFontSize;
  onFontSizeChange?: (next: StudyFontSize) => void;
  theme: LectraTheme;
  onThemeChange: (next: LectraTheme) => void;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  onPrint?: () => void;
  onClear?: () => void;
}) {
  const sizeIdx = fontSize ? STUDY_FONT_SIZES.indexOf(fontSize) : -1;
  const canDecrease = sizeIdx > 0;
  const canIncrease = sizeIdx >= 0 && sizeIdx < STUDY_FONT_SIZES.length - 1;

  return (
    <header
      className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-[var(--border-header)] px-4 backdrop-blur-xl transition-colors print:hidden md:px-6"
      style={{ backgroundColor: "var(--bg-header)" }}
    >
      <div className="flex items-center gap-2.5 sm:gap-3">
        {onToggleFocusMode && (
          <button
            type="button"
            onClick={onToggleFocusMode}
            aria-pressed={Boolean(focusMode)}
            aria-label={focusMode ? "Show outline sidebar (F)" : "Enter focus mode (F)"}
            title={focusMode ? "Show outline sidebar (F)" : "Focus mode — collapse outline (F)"}
            style={
              focusMode
                ? {
                    borderColor: "var(--accent-border-strong)",
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent-ink)",
                  }
                : undefined
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              focusMode
                ? ""
                : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            {focusMode ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
            <span className="hidden md:inline">{focusMode ? "Outline" : "Focus"}</span>
          </button>
        )}

        <div className="flex items-center gap-2.5">
          <div
            className="relative flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-on-accent)]"
            style={{ background: "var(--brand-bg)", boxShadow: "var(--brand-shadow)" }}
          >
            <GraduationCap size={17} strokeWidth={2} />
          </div>
          <span className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
            Lectra
          </span>
        </div>

        {(isDemo || mode) && (
          <div className="hidden h-4 w-px bg-[var(--border-strong)] sm:block" />
        )}

        {isDemo && (
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide"
            style={{
              borderColor: "var(--warning-border)",
              backgroundColor: "var(--warning-soft)",
              color: "var(--warning-ink)",
            }}
          >
            <Sparkles size={11} />
            Demo
          </span>
        )}

        {mode && (
          <span className="hidden items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] lg:inline-flex">
            {mode === "exam_focus" ? (
              <>
                <BookOpenCheck size={12} style={{ color: "var(--info)" }} />
                Exam Focus
              </>
            ) : (
              <>
                <FlaskConical size={12} style={{ color: "var(--accent)" }} />
                Deep Mastery
              </>
            )}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {fontSize && onFontSizeChange && (
          <div
            role="group"
            aria-label="Lesson text size"
            className="flex items-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)]"
            style={{ boxShadow: "var(--shadow-control)" }}
          >
            <button
              type="button"
              onClick={() => canDecrease && onFontSizeChange(STUDY_FONT_SIZES[sizeIdx - 1])}
              disabled={!canDecrease}
              title="Decrease text size"
              aria-label="Decrease text size"
              className="px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => onFontSizeChange(DEFAULT_STUDY_FONT_SIZE)}
              title={`Reset text size to ${DEFAULT_STUDY_FONT_SIZE}px`}
              className="border-x border-[var(--border-subtle)] px-2 py-1.5 font-mono text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            >
              {fontSize}px
            </button>
            <button
              type="button"
              onClick={() => canIncrease && onFontSizeChange(STUDY_FONT_SIZES[sizeIdx + 1])}
              disabled={!canIncrease}
              title="Increase text size"
              aria-label="Increase text size"
              className="px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
            >
              A+
            </button>
          </div>
        )}

        {/* Compact Paper / Dark dual-theme switcher */}
        <div
          role="group"
          aria-label="Color theme"
          className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-segmented-track)] p-0.5"
        >
          {(
            [
              ["paper", "Paper", BookOpen],
              ["midnight", "Dark", Moon],
            ] as const
          ).map(([value, label, Icon]) => {
            const active = theme === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onThemeChange(value)}
                aria-pressed={active}
                title={`Switch to ${label} theme`}
                className={`inline-flex items-center gap-1.5 rounded-[9px] px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-[var(--shadow-control)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon size={12} />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        {onPrint && (
          <button
            type="button"
            onClick={onPrint}
            title="Print or export cheat sheet as PDF"
            aria-label="Print or export cheat sheet as PDF"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            style={{ boxShadow: "var(--shadow-control)" }}
          >
            <Printer size={13} />
            <span className="hidden lg:inline">Print / PDF</span>
          </button>
        )}

        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            style={{ boxShadow: "var(--shadow-control)" }}
          >
            <Eraser size={13} />
            <span className="hidden xl:inline">New Upload / Clear</span>
            <span className="xl:hidden">Clear</span>
          </button>
        )}
      </div>
    </header>
  );
}
