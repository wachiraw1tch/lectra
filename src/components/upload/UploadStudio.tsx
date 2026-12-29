"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  BookOpenCheck,
  Check,
  FileText,
  FlaskConical,
  Languages,
  Layers,
  ListChecks,
  Sparkles,
  UploadCloud,
  WandSparkles,
} from "lucide-react";
import type { ApiErrorBody, LanguagePreference, LearningMode } from "@/types/lesson";
import { getPdfPageCount } from "@/lib/pdf/renderSlides";
import {
  createPageBatches,
  FIRST_BATCH_SIZE,
  getBatchSizeForMode,
} from "@/lib/lesson/mergeBatches";

const MAX_PAGES = 80;

export interface GenerateRequest {
  file: File;
  startPage: number;
  endPage: number;
  mode: LearningMode;
  languagePref: LanguagePreference;
}

export function UploadStudio({
  error,
  onGenerate,
  onDemo,
}: {
  error: ApiErrorBody | null;
  onGenerate: (req: GenerateRequest) => void;
  onDemo: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [start, setStart] = useState(1);
  const [end, setEnd] = useState(1);
  const [mode, setMode] = useState<LearningMode>("exam_focus");
  const [lang, setLang] = useState<LanguagePreference>("th_en");
  const [localError, setLocalError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = async (f: File | undefined) => {
    if (!f) return;
    setLocalError(null);
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      setLocalError("Please choose a PDF file.");
      return;
    }
    try {
      const n = await getPdfPageCount(f);
      setFile(f);
      setPageCount(n);
      setStart(1);
      setEnd(Math.min(n, MAX_PAGES));
    } catch {
      setLocalError("Could not read this PDF. It may be corrupted or password protected.");
    }
  };

  const clampStart = (v: number) => {
    const nextStart = Math.max(1, Math.min(v || 1, pageCount));
    setStart(nextStart);
    setEnd((e) => Math.max(nextStart, Math.min(e, nextStart + MAX_PAGES - 1, pageCount)));
  };
  const clampEnd = (v: number) => {
    const nextEnd = Math.max(1, Math.min(v || 1, pageCount));
    setEnd(nextEnd);
    setStart((s) => Math.min(nextEnd, Math.max(s, nextEnd - MAX_PAGES + 1, 1)));
  };

  const count = end - start + 1;
  const activeBatchSize = getBatchSizeForMode(mode);
  const batchCount = file ? createPageBatches(start, end, activeBatchSize).length : 0;
  const shownError = localError ? { error: localError, code: "LOCAL" } : error;

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-6 md:py-16">
      {/* Editorial Studio Hero */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="mb-10 text-center"
      >
        <div
          className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-semibold"
          style={{
            borderColor: "var(--accent-border)",
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent-ink)",
          }}
        >
          <Sparkles size={12} style={{ color: "var(--accent)" }} />
          AI Tutor Studio for Lecture Slides
        </div>

        <h1 className="mt-5 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl md:text-5xl">
          Turn static PDFs into{" "}
          <span style={{ color: "var(--accent)" }}>interactive mastery</span>
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
          Upload your lecture slides. Lectra unpacks every concept, bridges missing prerequisites,
          animates how systems work, and reinforces retention with active recall.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-xs text-[var(--text-secondary)]">
          {[
            { icon: Layers, text: "Interactive visualizers" },
            { icon: WandSparkles, text: "Step-by-step worked examples" },
            { icon: ListChecks, text: "Active recall quizzes" },
          ].map(({ icon: Icon, text }) => (
            <span
              key={text}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1"
              style={{ boxShadow: "var(--shadow-control)" }}
            >
              <Icon size={12} style={{ color: "var(--accent)" }} />
              {text}
            </span>
          ))}
        </div>
      </motion.div>

      {/* Main Editorial Studio Card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.06, ease: "easeOut" }}
        className="lectra-card space-y-8 rounded-3xl border border-[var(--border-card)] p-6 sm:p-9"
      >
        {/* Step 1: PDF Dropzone */}
        <div>
          <SectionLabel step="01" title="Lecture PDF" subtitle="Up to 80 pages per session" />
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files[0]);
            }}
            className="lectra-stage-grid group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed px-6 py-10 text-center outline-none transition duration-200 hover:border-[var(--accent)]"
            style={{
              borderColor: dragging
                ? "var(--accent)"
                : file
                  ? "var(--success-border)"
                  : "var(--border-strong)",
              backgroundColor: dragging ? "var(--accent-soft)" : undefined,
            }}
          >
            {file ? (
              <div className="flex w-full flex-col items-center gap-3 sm:flex-row sm:justify-between sm:text-left">
                <div className="flex items-center gap-3.5">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: "var(--success-border)",
                      backgroundColor: "var(--success-soft)",
                      color: "var(--success)",
                    }}
                  >
                    <FileText size={22} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-base font-semibold text-[var(--text-primary)]">
                      {file.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span
                        className="inline-flex items-center gap-1 font-medium"
                        style={{ color: "var(--success-ink)" }}
                      >
                        <Check size={12} /> Ready
                      </span>
                      <span>·</span>
                      <span className="font-mono">{pageCount} pages detected</span>
                    </div>
                  </div>
                </div>
                <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition group-hover:border-[var(--border-strong)] group-hover:text-[var(--text-primary)]">
                  Replace PDF
                </span>
              </div>
            ) : (
              <>
                <div
                  className="mb-3.5 flex h-13 w-13 items-center justify-center rounded-2xl border transition duration-200 group-hover:scale-105"
                  style={{
                    borderColor: "var(--accent-border)",
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <UploadCloud size={24} />
                </div>
                <div className="text-base font-semibold text-[var(--text-primary)]">
                  Drop your lecture PDF here, or{" "}
                  <span
                    className="underline decoration-1 underline-offset-4"
                    style={{ color: "var(--accent)" }}
                  >
                    browse files
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  Pages render locally in your browser · Supports diagrams, formulas &amp; tables
                </p>
              </>
            )}
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>

          {file && (
            <div className="lectra-inset mt-3.5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-center gap-3">
                <NumberField
                  label="From"
                  value={start}
                  onChange={clampStart}
                  min={1}
                  max={pageCount}
                />
                <span className="pt-4 text-[var(--text-muted)]">→</span>
                <NumberField label="To" value={end} onChange={clampEnd} min={1} max={pageCount} />
              </div>

              <div className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-right">
                <span className="font-semibold text-[var(--text-primary)]">
                  {count} slide{count > 1 ? "s" : ""}
                </span>{" "}
                selected (max {MAX_PAGES})
                {batchCount > 1 && (
                  <div className="mt-0.5 text-[var(--text-muted)]">
                    Fast start: first {FIRST_BATCH_SIZE} slides, then {batchCount - 1} background
                    batch{batchCount - 1 > 1 ? "es" : ""} of up to {activeBatchSize}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Step 2: Study Mode */}
        <div>
          <SectionLabel step="02" title="Learning Depth" />
          <div className="grid gap-3 sm:grid-cols-2">
            <ModeCard
              active={mode === "exam_focus"}
              onClick={() => setMode("exam_focus")}
              icon={<BookOpenCheck size={18} />}
              tone="info"
              badge="Fast"
              title="Exam Focus"
              desc="High-yield core bullets and essential gap fills built for rapid revision."
            />
            <ModeCard
              active={mode === "deep_mastery"}
              onClick={() => setMode("deep_mastery")}
              icon={<FlaskConical size={18} />}
              tone="accent"
              badge="Tutor Grade"
              title="Deep Mastery"
              desc="Full slide teaching, intuitive analogies, worked examples & exam pitfalls."
            />
          </div>
        </div>

        {/* Step 3: Language Segmented Control */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
            <Languages size={14} style={{ color: "var(--accent)" }} />
            Explanation Language
          </div>
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-segmented-track)] p-1">
            {(
              [
                ["th_en", "Thai + English terms"],
                ["auto", "Auto-match slides"],
              ] as const
            ).map(([value, label]) => {
              const active = lang === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setLang(value)}
                  className={`relative rounded-lg px-4 py-2 text-sm font-medium transition ${
                    active
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="upload-lang-thumb"
                      transition={{ type: "spring", stiffness: 440, damping: 32 }}
                      className="absolute inset-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-segmented-active)]"
                      style={{ boxShadow: "var(--shadow-control)" }}
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Error Alert */}
        {shownError && (
          <div
            className="flex gap-3 rounded-2xl border p-4 text-sm"
            style={{
              borderColor: "var(--danger-border)",
              backgroundColor: "var(--danger-soft)",
            }}
          >
            <AlertTriangle size={18} className="mt-0.5 shrink-0" style={{ color: "var(--danger)" }} />
            <div>
              <div className="font-semibold" style={{ color: "var(--danger-ink)" }}>
                {shownError.error}
              </div>
              {"hint" in shownError && shownError.hint && (
                <div className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                  {shownError.hint}
                </div>
              )}
              {shownError.code === "MISSING_API_KEY" && (
                <button
                  type="button"
                  onClick={onDemo}
                  className="mt-2 text-xs font-semibold underline underline-offset-4"
                  style={{ color: "var(--accent-ink)" }}
                >
                  Try the interactive demo lesson instead →
                </button>
              )}
            </div>
          </div>
        )}

        {/* Action Row */}
        <div className="flex flex-col gap-3 border-t border-[var(--border-divider)] pt-6 sm:flex-row">
          <button
            type="button"
            disabled={!file}
            onClick={() =>
              file &&
              onGenerate({ file, startPage: start, endPage: end, mode, languagePref: lang })
            }
            className="lectra-btn-primary flex flex-1 items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold outline-none transition hover:-translate-y-px active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:translate-y-0"
          >
            <WandSparkles size={16} />
            Generate Interactive Lesson
          </button>

          <button
            type="button"
            onClick={onDemo}
            className="inline-flex items-center justify-center gap-2 rounded-xl border px-5 py-3.5 text-sm font-semibold transition hover:brightness-97 active:scale-[0.99]"
            style={{
              borderColor: "var(--warning-border)",
              backgroundColor: "var(--warning-soft)",
              color: "var(--warning-ink)",
            }}
          >
            <Sparkles size={15} style={{ color: "var(--warning)" }} />
            Try Demo Lesson (HTTP &amp; TCP)
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function SectionLabel({
  step,
  title,
  subtitle,
}: {
  step: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-3.5 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span
          className="rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-pill-muted)",
            color: "var(--accent-ink)",
          }}
        >
          {step}
        </span>
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          {title}
        </span>
      </div>
      {subtitle && <span className="text-xs text-[var(--text-muted)]">{subtitle}</span>}
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
        className="w-22 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--accent)]"
      />
    </label>
  );
}

function ModeCard({
  active,
  onClick,
  icon,
  tone,
  badge,
  title,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  tone: "info" | "accent";
  badge: string;
  title: string;
  desc: string;
}) {
  const vars =
    tone === "accent"
      ? {
          color: "var(--accent)",
          ink: "var(--accent-ink)",
          soft: "var(--accent-soft)",
          border: "var(--accent-border-strong)",
          badgeBorder: "var(--accent-border)",
        }
      : {
          color: "var(--info)",
          ink: "var(--info-ink)",
          soft: "var(--info-soft)",
          border: "var(--info-border)",
          badgeBorder: "var(--info-border)",
        };

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative rounded-2xl border p-4 text-left outline-none transition duration-200 hover:-translate-y-px"
      style={
        active
          ? {
              borderColor: vars.border,
              backgroundColor: vars.soft,
              boxShadow: "var(--shadow-control)",
            }
          : {
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-card-subtle)",
            }
      }
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <span style={{ color: vars.color }}>{icon}</span>
          {title}
        </div>
        <span
          className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
          style={{
            borderColor: vars.badgeBorder,
            backgroundColor: active ? "var(--bg-card)" : vars.soft,
            color: vars.ink,
          }}
        >
          {badge}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{desc}</p>
    </button>
  );
}
