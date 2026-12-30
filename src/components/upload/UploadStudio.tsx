"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  BookMarked,
  BookOpenCheck,
  Check,
  Clock,
  FileText,
  FlaskConical,
  HardDrive,
  KeyRound,
  Languages,
  Layers,
  ListChecks,
  Presentation,
  Sparkles,
  Trash2,
  UploadCloud,
  WandSparkles,
  Zap,
} from "lucide-react";
import type { ApiErrorBody, LanguagePreference, LearningMode } from "@/types/lesson";
import { getPdfPageCount } from "@/lib/pdf/renderSlides";
import {
  createPageBatches,
  FIRST_BATCH_SIZE,
  getBatchSizeForMode,
} from "@/lib/lesson/mergeBatches";
import {
  computePdfLessonId,
  getLibraryLesson,
  isIncompleteLibraryRecord,
  resolveRecordCompleteness,
  type LibraryLessonRecord,
} from "@/lib/storage/lessonDb";
import { cleanMathText } from "@/components/ui/RichText";

const MAX_PAGES = 60;

export interface GenerateRequest {
  file: File;
  startPage: number;
  endPage: number;
  pageCount?: number;
  mode: LearningMode;
  languagePref: LanguagePreference;
}

function formatLastOpened(ts: number): string {
  const diffMs = Math.max(0, Date.now() - ts);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;
  try {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(
      new Date(ts),
    );
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

export function UploadStudio({
  error,
  libraryItems,
  hasCustomKey = false,
  onGenerate,
  onDemo,
  onOpenApiKey,
  onOpenLibraryItem,
  onDeleteLibraryItem,
  onCacheHit,
}: {
  error: ApiErrorBody | null;
  libraryItems: LibraryLessonRecord[];
  hasCustomKey?: boolean;
  onGenerate: (req: GenerateRequest) => void;
  onDemo: () => void;
  onOpenApiKey?: () => void;
  onOpenLibraryItem: (record: LibraryLessonRecord) => void;
  onDeleteLibraryItem: (id: string) => void;
  onCacheHit: (record: LibraryLessonRecord, sourceReq: GenerateRequest) => void;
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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleFile = async (f: File | undefined) => {
    if (!f) return;
    setLocalError(null);
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      setLocalError("Please choose a PDF file.");
      return;
    }
    try {
      const [n, fingerprint] = await Promise.all([
        getPdfPageCount(f),
        computePdfLessonId(f, mode),
      ]);
      const cached = await getLibraryLesson(fingerprint);
      if (cached && !isIncompleteLibraryRecord(cached)) {
        onCacheHit(cached, {
          file: f,
          startPage: 1,
          endPage: Math.min(n, MAX_PAGES),
          pageCount: n,
          mode,
          languagePref: lang,
        });
        return;
      }
      setFile(f);
      setPageCount(n);
      setStart(cached?.startPage ? Math.max(1, Math.min(cached.startPage, n)) : 1);
      setEnd(
        cached?.endPage
          ? Math.max(1, Math.min(cached.endPage, n, MAX_PAGES))
          : Math.min(n, MAX_PAGES),
      );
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
  const previewBatches = file ? createPageBatches(start, end, activeBatchSize) : [];
  const batchCount = previewBatches.length;
  const firstBatchCount = previewBatches[0]
    ? previewBatches[0].pageEnd - previewBatches[0].pageStart + 1
    : FIRST_BATCH_SIZE;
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
        {/* Step 1: PDF Dropzone + Zero-Friction 0ms Sample Lesson CTA */}
        <div>
          <SectionLabel step="01" title="Lecture PDF" subtitle={`Up to ${MAX_PAGES} pages per session`} />
          <div className={file ? "" : "grid grid-cols-1 gap-3.5 md:grid-cols-[1fr_248px]"}>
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
                void handleFile(e.dataTransfer.files[0]);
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
                    Pages render locally in your browser · Previously generated PDFs open instantly
                  </p>
                </>
              )}
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  void handleFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>

            {!file && (
              <div className="lectra-inset flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] p-4 text-left">
                <div>
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{
                      borderColor: "var(--warning-border)",
                      backgroundColor: "var(--warning-soft)",
                      color: "var(--warning-ink)",
                    }}
                  >
                    <Zap size={11} style={{ color: "var(--warning)" }} />
                    Instant Preview · 0ms
                  </span>
                  <h3 className="mt-2.5 text-sm font-semibold leading-snug text-[var(--text-primary)]">
                    OS: Process Synchronization
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    4 full modules, StepFlow &amp; Compare diagrams, Worked Examples, Quiz &amp;
                    Pipeline Stats — zero API wait.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onDemo}
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition hover:brightness-97 active:scale-[0.99]"
                  style={{
                    borderColor: "var(--warning-border)",
                    backgroundColor: "var(--warning-soft)",
                    color: "var(--warning-ink)",
                  }}
                >
                  <Sparkles size={13} style={{ color: "var(--warning)" }} />
                  ลองดูบทเรียนตัวอย่าง · 0ms
                </button>
              </div>
            )}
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
                    Fast start: first {firstBatchCount} slides, then {batchCount - 1} background
                    batch{batchCount - 1 > 1 ? "es" : ""} (~{activeBatchSize} slides each)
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

        {/* Error / Rate-Limit Alert */}
        {shownError && (
          <div
            className="flex gap-3 rounded-2xl border p-4 text-sm"
            style={
              shownError.code === "DEMO_RATE_LIMITED"
                ? {
                    borderColor: "var(--warning-border)",
                    backgroundColor: "var(--warning-soft)",
                  }
                : {
                    borderColor: "var(--danger-border)",
                    backgroundColor: "var(--danger-soft)",
                  }
            }
          >
            <AlertTriangle
              size={18}
              className="mt-0.5 shrink-0"
              style={{
                color:
                  shownError.code === "DEMO_RATE_LIMITED" ? "var(--warning)" : "var(--danger)",
              }}
            />
            <div>
              <div
                className="font-semibold"
                style={{
                  color:
                    shownError.code === "DEMO_RATE_LIMITED"
                      ? "var(--warning-ink)"
                      : "var(--danger-ink)",
                }}
              >
                {shownError.error}
              </div>
              {"hint" in shownError && shownError.hint && (
                <div className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                  {shownError.hint}
                </div>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-4">
                {onOpenApiKey &&
                  (shownError.code === "DEMO_RATE_LIMITED" ||
                    shownError.code === "RATE_LIMITED" ||
                    shownError.code === "MISSING_API_KEY" ||
                    shownError.code === "INVALID_API_KEY") && (
                    <button
                      type="button"
                      onClick={onOpenApiKey}
                      className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-4"
                      style={{ color: "var(--accent-ink)" }}
                    >
                      <KeyRound size={12} />
                      Add your Gemini API key →
                    </button>
                  )}
                {(shownError.code === "MISSING_API_KEY" ||
                  shownError.code === "DEMO_RATE_LIMITED") && (
                  <button
                    type="button"
                    onClick={onDemo}
                    className="text-xs font-semibold underline underline-offset-4"
                    style={{ color: "var(--warning-ink)" }}
                  >
                    Try the instant 0ms Sample Lesson →
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Action Row */}
        <div className="space-y-3 border-t border-[var(--border-divider)] pt-6">
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={!file}
              onClick={() =>
                file &&
                onGenerate({
                  file,
                  startPage: start,
                  endPage: end,
                  pageCount,
                  mode,
                  languagePref: lang,
                })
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
              Try Sample Lesson · 0ms
            </button>
          </div>

          {onOpenApiKey && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--text-muted)]">
              <span>
                {hasCustomKey
                  ? "Using your personal Gemini API key (rate limits bypassed)."
                  : "Have your own Gemini key? Paste it locally for higher limits."}
              </span>
              <button
                type="button"
                onClick={onOpenApiKey}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1 font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <KeyRound
                  size={12}
                  style={hasCustomKey ? { color: "var(--success)" } : undefined}
                />
                {hasCustomKey ? "Manage API Key" : "Use your own API Key"}
              </button>
            </div>
          )}
        </div>
      </motion.div>

      {/* My Library Shelf */}
      {libraryItems.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1, ease: "easeOut" }}
          aria-labelledby="my-library-heading"
          className="mt-10 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-xl border"
                style={{
                  borderColor: "var(--accent-border)",
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <BookMarked size={15} />
              </span>
              <div>
                <h2
                  id="my-library-heading"
                  className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  My Library{" "}
                  <span className="font-normal text-[var(--text-muted)]">· บทเรียนล่าสุด</span>
                </h2>
              </div>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                {libraryItems.length} saved
              </span>
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <HardDrive size={12} />
              Stored locally in browser
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {libraryItems.map((item) => {
              const totalModules = Math.max(item.lesson.modules.length, 1);
              const completedCount = (item.completedModuleIds ?? []).filter((id) =>
                item.lesson.modules.some((m) => m.id === id),
              ).length;
              const pct = Math.round((completedCount / totalModules) * 100);
              const isConfirming = confirmDeleteId === item.id;
              const completeness = resolveRecordCompleteness(item);
              const isIncomplete = Boolean(completeness && !completeness.isComplete);
              const partialCount = item.failedBatchMeta?.failedBatchIndices?.length ?? 0;

              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (isConfirming) return;
                    onOpenLibraryItem(item);
                  }}
                  onKeyDown={(e) => {
                    if (isConfirming) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenLibraryItem(item);
                    }
                  }}
                  className="lectra-card group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border-card)] p-5 text-left outline-none transition duration-200 hover:-translate-y-px hover:border-[var(--accent-border-strong)]"
                >
                  <div>
                    {/* Card top badges & inline delete confirmation */}
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                          style={
                            item.mode === "deep_mastery"
                              ? {
                                  borderColor: "var(--accent-border)",
                                  backgroundColor: "var(--accent-soft)",
                                  color: "var(--accent-ink)",
                                }
                              : {
                                  borderColor: "var(--info-border)",
                                  backgroundColor: "var(--info-soft)",
                                  color: "var(--info-ink)",
                                }
                          }
                        >
                          {item.mode === "deep_mastery" ? (
                            <>
                              <FlaskConical size={11} style={{ color: "var(--accent)" }} />
                              Deep Mastery
                            </>
                          ) : (
                            <>
                              <BookOpenCheck size={11} style={{ color: "var(--info)" }} />
                              Exam Focus
                            </>
                          )}
                        </span>

                        {isIncomplete && completeness ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              borderColor: "var(--warning-border)",
                              backgroundColor: "var(--warning-soft)",
                              color: "var(--warning-ink)",
                            }}
                          >
                            ไม่ครบ {completeness.loadedSlidesCount}/
                            {completeness.expectedSlidesCount} หน้า
                          </span>
                        ) : (
                          partialCount > 0 &&
                          item.failedBatchMeta && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                              style={{
                                borderColor: "var(--warning-border)",
                                backgroundColor: "var(--warning-soft)",
                                color: "var(--warning-ink)",
                              }}
                            >
                              {item.failedBatchMeta.completedBatches}/
                              {item.failedBatchMeta.totalBatches} batches
                            </span>
                          )
                        )}
                      </div>

                      {isConfirming ? (
                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteLibraryItem(item.id);
                            }}
                            className="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition hover:brightness-95"
                            style={{
                              backgroundColor: "var(--danger)",
                              color: "var(--text-on-accent)",
                            }}
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${item.title}`}
                          title="Remove from My Library"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(item.id);
                          }}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] opacity-70 transition hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] hover:opacity-100"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="line-clamp-2 text-base font-semibold leading-snug text-[var(--text-primary)] transition group-hover:text-[var(--accent-ink)]">
                      {cleanMathText(item.title)}
                    </h3>

                    {/* File & metadata */}
                    <p
                      title={item.fileName}
                      className="mt-1 truncate font-mono text-xs text-[var(--text-muted)]"
                    >
                      {item.fileName}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Presentation size={12} className="text-[var(--text-muted)]" />
                        {item.pageCount} page{item.pageCount === 1 ? "" : "s"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Layers size={12} className="text-[var(--text-muted)]" />
                        {item.lesson.modules.length} module
                        {item.lesson.modules.length === 1 ? "" : "s"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} className="text-[var(--text-muted)]" />
                        {formatLastOpened(item.lastOpenedAt || item.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Completion progress bar */}
                  <div className="mt-4 border-t border-[var(--border-divider)] pt-3">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {completedCount}/{item.lesson.modules.length} completed
                      </span>
                      <span
                        className="font-mono font-semibold"
                        style={{
                          color: pct === 100 ? "var(--success-ink)" : "var(--text-primary)",
                        }}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-progress-track)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          background:
                            pct === 100
                              ? "var(--progress-fill-complete)"
                              : "var(--progress-fill)",
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>
      )}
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
