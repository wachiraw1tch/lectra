"use client";

import { useRef, useState } from "react";
import { AlertTriangle, BookOpenCheck, FileUp, FlaskConical, Rocket, Zap } from "lucide-react";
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
    <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
      <div className="mb-10 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/25 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">
          <Zap size={12} /> AI tutor for lecture slides
        </span>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-white md:text-5xl">
          Turn slides into <span className="bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">interactive lessons</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-zinc-400">
          Upload a lecture PDF. Lectra fills the gaps between slides, animates the hard parts, and quizzes you with active recall.
        </p>
      </div>

      <div className="space-y-6 rounded-2xl border border-white/10 bg-[#111218] p-5 md:p-7">
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); }}
          className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-9 text-center transition ${
            dragging ? "border-indigo-400 bg-indigo-500/10" : "border-white/15 hover:border-white/30 hover:bg-white/[0.02]"
          }`}
        >
          <FileUp size={26} className="text-indigo-300" />
          {file ? (
            <>
              <div className="text-sm font-medium text-white">{file.name}</div>
              <div className="text-xs text-zinc-500">{pageCount} pages · click to change</div>
            </>
          ) : (
            <>
              <div className="text-sm font-medium text-zinc-200">Drop your PDF here or click to browse</div>
              <div className="text-xs text-zinc-500">Slides are rendered in your browser — nothing is uploaded until you generate</div>
            </>
          )}
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
        </div>

        {file && (
          <div className="flex flex-wrap items-end gap-4">
            <NumberField label="From page" value={start} onChange={clampStart} min={1} max={pageCount} />
            <NumberField label="To page" value={end} onChange={clampEnd} min={1} max={pageCount} />
            <p className="pb-2 text-xs text-zinc-500">
              {count} slide{count > 1 ? "s" : ""} selected (max {MAX_PAGES})
              {batchCount > 1
                ? ` · Fast start with first ${FIRST_BATCH_SIZE} slides, then ${batchCount - 1} background batch${batchCount - 1 > 1 ? "es" : ""} of up to ${activeBatchSize}.`
                : "."}
            </p>
          </div>
        )}

        <div>
          <Label>Learning depth</Label>
          <div className="grid gap-3 sm:grid-cols-2">
            <ModeCard active={mode === "exam_focus"} onClick={() => setMode("exam_focus")} icon={<BookOpenCheck size={18} />} title="Exam Focus" desc="Concise. Fills only the essential gaps." />
            <ModeCard active={mode === "deep_mastery"} onClick={() => setMode("deep_mastery")} icon={<FlaskConical size={18} />} title="Deep Mastery" desc="Rich intuition, analogies, prerequisites." />
          </div>
        </div>

        <div>
          <Label>Language</Label>
          <div className="flex flex-wrap gap-2">
            {([["th_en", "Thai + English terms"], ["auto", "Auto-match slides"]] as const).map(([v, t]) => (
              <button
                key={v}
                onClick={() => setLang(v)}
                className={`rounded-lg border px-3.5 py-2 text-sm transition ${lang === v ? "border-indigo-400/60 bg-indigo-500/15 text-white" : "border-white/10 text-zinc-400 hover:text-zinc-200"}`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {shownError && (
          <div className="flex gap-3 rounded-xl border border-red-400/25 bg-red-500/10 p-4 text-sm">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-300" />
            <div>
              <div className="font-medium text-red-100">{shownError.error}</div>
              {"hint" in shownError && shownError.hint && <div className="mt-1 text-red-200/70">{shownError.hint}</div>}
              {shownError.code === "MISSING_API_KEY" && (
                <button onClick={onDemo} className="mt-2 text-xs font-medium text-amber-300 underline underline-offset-2">Try the demo lesson instead</button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            disabled={!file}
            onClick={() => file && onGenerate({ file, startPage: start, endPage: end, mode, languagePref: lang })}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Rocket size={16} /> Generate Interactive Lesson
          </button>
          <button
            onClick={onDemo}
            className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-5 py-3 text-sm font-semibold text-amber-200 transition hover:bg-amber-500/20"
          >
            <FlaskConical size={16} /> Try Demo Lesson (HTTP &amp; TCP)
          </button>
        </div>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">{children}</div>;
}

function NumberField({ label, value, onChange, min, max }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-zinc-500">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
        className="w-24 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400/60"
      />
    </label>
  );
}

function ModeCard({ active, onClick, icon, title, desc }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; desc: string }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-xl border p-4 text-left transition ${active ? "border-indigo-400/60 bg-indigo-500/10" : "border-white/10 hover:border-white/25"}`}
    >
      <div className={`mb-1.5 flex items-center gap-2 text-sm font-semibold ${active ? "text-white" : "text-zinc-300"}`}>
        <span className="text-indigo-300">{icon}</span> {title}
      </div>
      <div className="text-xs text-zinc-500">{desc}</div>
    </button>
  );
}
