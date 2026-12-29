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
      {/* Studio Hero */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="mb-10 text-center"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/25 bg-indigo-500/[0.09] px-3.5 py-1 text-xs font-medium text-indigo-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <Sparkles size={12} className="text-indigo-300" />
          AI Tutor Studio for Lecture Slides
        </div>

        <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl md:text-5xl">
          Turn static PDFs into{" "}
          <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-sky-300 bg-clip-text text-transparent">
            interactive mastery
          </span>
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
          Upload your lecture slides. Lectra unpacks every concept, bridges missing prerequisites,
          animates how systems work, and reinforces retention with active recall.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-xs text-zinc-400">
          {[
            { icon: Layers, text: "Interactive visualizers" },
            { icon: WandSparkles, text: "Step-by-step worked examples" },
            { icon: ListChecks, text: "Active recall quizzes" },
          ].map(({ icon: Icon, text }) => (
            <span
              key={text}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.025] px-3 py-1"
            >
              <Icon size={12} className="text-indigo-300/80" />
              {text}
            </span>
          ))}
        </div>
      </motion.div>

      {/* Main Studio Card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.06, ease: "easeOut" }}
        className="lectra-card space-y-8 rounded-3xl border border-white/[0.09] p-6 sm:p-9"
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
            className={`lectra-stage-grid group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center outline-none transition duration-200 focus-visible:border-indigo-400/70 focus-visible:ring-4 focus-visible:ring-indigo-500/15 ${
              dragging
                ? "border-indigo-400 bg-indigo-500/[0.12] ring-4 ring-indigo-500/15"
                : file
                  ? "border-emerald-400/35 hover:border-emerald-400/55"
                  : "border-white/[0.14] hover:border-indigo-400/50 hover:bg-white/[0.02]"
            }`}
          >
            {file ? (
              <div className="flex w-full flex-col items-center gap-3 sm:flex-row sm:justify-between sm:text-left">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                    <FileText size={22} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-base font-semibold text-white">{file.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <Check size={12} /> Ready
                      </span>
                      <span>·</span>
                      <span className="font-mono">{pageCount} pages detected</span>
                    </div>
                  </div>
                </div>
                <span className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-300 transition group-hover:border-white/25 group-hover:text-white">
                  Replace PDF
                </span>
              </div>
            ) : (
              <>
                <div className="mb-3.5 flex h-13 w-13 items-center justify-center rounded-2xl border border-indigo-400/25 bg-indigo-500/[0.12] text-indigo-300 shadow-[0_0_24px_-4px_rgba(99,102,241,0.45)] transition duration-200 group-hover:scale-105 group-hover:border-indigo-400/45">
                  <UploadCloud size={24} />
                </div>
                <div className="text-base font-semibold text-zinc-100">
                  Drop your lecture PDF here, or{" "}
                  <span className="text-indigo-300 underline decoration-indigo-400/40 underline-offset-4">
                    browse files
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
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
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-black/30 px-4 py-3">
              <div className="flex items-center gap-3">
                <NumberField
                  label="From"
                  value={start}
                  onChange={clampStart}
                  min={1}
                  max={pageCount}
                />
                <span className="pt-4 text-zinc-600">→</span>
                <NumberField label="To" value={end} onChange={clampEnd} min={1} max={pageCount} />
              </div>

              <div className="text-xs leading-relaxed text-zinc-400 sm:text-right">
                <span className="font-semibold text-zinc-200">
                  {count} slide{count > 1 ? "s" : ""}
                </span>{" "}
                selected (max {MAX_PAGES})
                {batchCount > 1 && (
                  <div className="mt-0.5 text-zinc-500">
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
              accent="sky"
              badge="Fast"
              title="Exam Focus"
              desc="High-yield core bullets and essential gap fills built for rapid revision."
            />
            <ModeCard
              active={mode === "deep_mastery"}
              onClick={() => setMode("deep_mastery")}
              icon={<FlaskConical size={18} />}
              accent="violet"
              badge="Tutor Grade"
              title="Deep Mastery"
              desc="Full slide teaching, intuitive analogies, worked examples & exam pitfalls."
            />
          </div>
        </div>

        {/* Step 3: Language Segmented Control */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-400">
            <Languages size={14} className="text-indigo-300" />
            Explanation Language
          </div>
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-black/40 p-1">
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
                    active ? "text-white" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="upload-lang-thumb"
                      transition={{ type: "spring", stiffness: 440, damping: 32 }}
                      className="absolute inset-0 rounded-lg border border-indigo-400/40 bg-indigo-500/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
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
          <div className="flex gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/[0.09] p-4 text-sm">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-300" />
            <div>
              <div className="font-semibold text-rose-100">{shownError.error}</div>
              {"hint" in shownError && shownError.hint && (
                <div className="mt-1 leading-relaxed text-rose-200/75">{shownError.hint}</div>
              )}
              {shownError.code === "MISSING_API_KEY" && (
                <button
                  type="button"
                  onClick={onDemo}
                  className="mt-2 text-xs font-semibold text-amber-300 underline underline-offset-4 hover:text-amber-200"
                >
                  Try the interactive demo lesson instead →
                </button>
              )}
            </div>
          </div>
        )}

        {/* Action Row */}
        <div className="flex flex-col gap-3 border-t border-white/[0.07] pt-6 sm:flex-row">
          <button
            type="button"
            disabled={!file}
            onClick={() =>
              file &&
              onGenerate({ file, startPage: start, endPage: end, mode, languagePref: lang })
            }
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500 px-6 py-3.5 text-sm font-semibold text-white outline-none shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_8px_24px_-6px_rgba(99,102,241,0.55)] transition hover:-translate-y-px hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_12px_30px_-6px_rgba(99,102,241,0.7)] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-indigo-300/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#10121b] active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:translate-y-0"
          >
            <WandSparkles size={16} />
            Generate Interactive Lesson
          </button>

          <button
            type="button"
            onClick={onDemo}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/[0.09] px-5 py-3.5 text-sm font-semibold text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition hover:border-amber-400/50 hover:bg-amber-500/[0.16] hover:text-amber-100 active:scale-[0.99]"
          >
            <Sparkles size={15} className="text-amber-300" />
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
        <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-300">
          {step}
        </span>
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-300">
          {title}
        </span>
      </div>
      {subtitle && <span className="text-xs text-zinc-500">{subtitle}</span>}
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
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
        {label}
      </span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
        className="w-22 rounded-lg border border-white/10 bg-[#0b0c12] px-3 py-1.5 font-mono text-sm text-white outline-none transition focus:border-indigo-400/60 focus:ring-2 focus:ring-indigo-500/20"
      />
    </label>
  );
}

function ModeCard({
  active,
  onClick,
  icon,
  accent,
  badge,
  title,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  accent: "sky" | "violet";
  badge: string;
  title: string;
  desc: string;
}) {
  const activeStyle =
    accent === "violet"
      ? "border-violet-400/50 bg-violet-500/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
      : "border-sky-400/50 bg-sky-500/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]";
  const iconTone = accent === "violet" ? "text-violet-300" : "text-sky-300";
  const badgeTone =
    accent === "violet"
      ? "border-violet-400/30 bg-violet-500/15 text-violet-200"
      : "border-sky-400/30 bg-sky-500/15 text-sky-200";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative rounded-2xl border p-4 text-left outline-none transition duration-200 hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-indigo-400/50 ${
        active
          ? activeStyle
          : "border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div
          className={`flex items-center gap-2 text-sm font-semibold ${
            active ? "text-white" : "text-zinc-200"
          }`}
        >
          <span className={iconTone}>{icon}</span>
          {title}
        </div>
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeTone}`}>
          {badge}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-zinc-400">{desc}</p>
    </button>
  );
}
