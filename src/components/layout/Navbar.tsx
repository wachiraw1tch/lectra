"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  BookOpenCheck,
  ChevronDown,
  Download,
  Eraser,
  FileText,
  FlaskConical,
  GraduationCap,
  KeyRound,
  Layers,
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
  onExportMarkdown,
  onExportAnki,
  hasCustomKey,
  onOpenApiKey,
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
  onExportMarkdown?: () => void;
  onExportAnki?: () => void;
  hasCustomKey?: boolean;
  onOpenApiKey?: () => void;
  onClear?: () => void;
}) {
  const [exportOpen, setExportOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExportOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [exportOpen]);

  const sizeIdx = fontSize ? STUDY_FONT_SIZES.indexOf(fontSize) : -1;
  const canDecrease = sizeIdx > 0;
  const canIncrease = sizeIdx >= 0 && sizeIdx < STUDY_FONT_SIZES.length - 1;
  const hasExport = Boolean(onExportMarkdown || onExportAnki);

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
            Sample · 0ms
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

        {onOpenApiKey && (
          <button
            type="button"
            onClick={onOpenApiKey}
            title={
              hasCustomKey
                ? "Custom Gemini API key active (click to manage)"
                : "Bring your own Gemini API key (optional)"
            }
            aria-label="Manage Gemini API key"
            style={
              hasCustomKey
                ? {
                    borderColor: "var(--success-border)",
                    backgroundColor: "var(--success-soft)",
                    color: "var(--success-ink)",
                  }
                : { boxShadow: "var(--shadow-control)" }
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              hasCustomKey
                ? "hover:brightness-97"
                : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            <KeyRound size={12} style={hasCustomKey ? { color: "var(--success)" } : undefined} />
            <span className="hidden md:inline">{hasCustomKey ? "API Key" : "API Key"}</span>
            {hasCustomKey && (
              <span
                aria-hidden
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: "var(--success)" }}
              />
            )}
          </button>
        )}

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

        {hasExport && (
          <div ref={exportMenuRef} className="lectra-no-print relative print:hidden">
            <button
              type="button"
              onClick={() => setExportOpen((prev) => !prev)}
              aria-expanded={exportOpen}
              aria-haspopup="menu"
              title="Export study sheet or Anki flashcards"
              aria-label="Export study sheet or Anki flashcards"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
              style={{ boxShadow: "var(--shadow-control)" }}
            >
              <Download size={13} />
              <span className="hidden lg:inline">Export</span>
              <ChevronDown
                size={12}
                className={`transition-transform duration-150 ${exportOpen ? "rotate-180" : ""}`}
              />
            </button>

            {exportOpen && (
              <div
                role="menu"
                aria-label="Export options"
                className="lectra-card absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-[var(--border-card)] p-1.5"
                style={{ boxShadow: "0 14px 36px -10px rgba(26, 26, 25, 0.22)" }}
              >
                {onExportMarkdown && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      onExportMarkdown();
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[var(--bg-control-hover)]"
                  >
                    <span
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                      style={{
                        borderColor: "var(--accent-border)",
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <FileText size={14} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-[var(--text-primary)]">
                        Export Markdown (.md)
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                        Notion / Obsidian study sheet
                      </span>
                    </span>
                  </button>
                )}

                {onExportAnki && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      onExportAnki();
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[var(--bg-control-hover)]"
                  >
                    <span
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                      style={{
                        borderColor: "var(--info-border)",
                        backgroundColor: "var(--info-soft)",
                        color: "var(--info)",
                      }}
                    >
                      <Layers size={14} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-[var(--text-primary)]">
                        Export Anki Deck (.csv)
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                        UTF-8 flashcards (Quiz + Pitfalls)
                      </span>
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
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
