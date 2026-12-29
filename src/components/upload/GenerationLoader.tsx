"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, Sparkles, X } from "lucide-react";

const STAGES = [
  "Reading slides and diagrams…",
  "Finding gaps between slides…",
  "Writing explanations and analogies…",
  "Designing interactive visuals…",
  "Composing active recall quizzes…",
];

export interface GenerationStatus {
  phase: "rendering" | "analyzing";
  batchIndex: number;
  totalBatches: number;
  pageStart: number;
  pageEnd: number;
  renderCurrent?: number;
  renderTotal?: number;
  completedBatches: number;
}

export function GenerationLoader({
  status,
  onCancel,
}: {
  status: GenerationStatus;
  onCancel: () => void;
}) {
  const animKey = `${status.batchIndex}-${status.phase}`;
  const [anim, setAnim] = useState({ key: animKey, stage: 0, simFraction: 0 });
  const stage = anim.key === animKey ? anim.stage : 0;
  const simFraction = anim.key === animKey ? anim.simFraction : 0;

  useEffect(() => {
    if (status.phase !== "analyzing") return;
    const stageTimer = setInterval(() => {
      setAnim((prev) => ({
        key: animKey,
        stage: Math.min((prev.key === animKey ? prev.stage : 0) + 1, STAGES.length - 1),
        simFraction: prev.key === animKey ? prev.simFraction : 0,
      }));
    }, 6000);
    const barTimer = setInterval(() => {
      // Gently advance towards 0.90 of the current batch while waiting on Gemini.
      setAnim((prev) => {
        const curFrac = prev.key === animKey ? prev.simFraction : 0;
        return {
          key: animKey,
          stage: prev.key === animKey ? prev.stage : 0,
          simFraction: curFrac + (0.9 - curFrac) * 0.08,
        };
      });
    }, 900);
    return () => {
      clearInterval(stageTimer);
      clearInterval(barTimer);
    };
  }, [status.phase, animKey]);

  const batchWeight = 1 / Math.max(status.totalBatches, 1);
  const renderRatio =
    status.renderTotal && status.renderTotal > 0
      ? (status.renderCurrent ?? 0) / status.renderTotal
      : 0;
  const inBatchProgress =
    status.phase === "rendering" ? renderRatio * 0.15 : 0.15 + simFraction * 0.85;
  const overallPercent = Math.min(
    99,
    Math.max(2, Math.round((status.completedBatches + inBatchProgress) * batchWeight * 100)),
  );

  const rangeText =
    status.pageStart === status.pageEnd
      ? `slide ${status.pageStart}`
      : `slides ${status.pageStart}–${status.pageEnd}`;
  const batchSuffix =
    status.totalBatches > 1 ? ` (Batch ${status.batchIndex} of ${status.totalBatches})` : "";

  const headline =
    status.phase === "rendering"
      ? `Rendering ${rangeText}${batchSuffix}…`
      : `Analyzing ${rangeText}${batchSuffix}…`;

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-24 text-center">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
        className="mb-6 text-indigo-400"
      >
        <Sparkles size={36} />
      </motion.div>

      <h2 className="text-lg font-semibold text-white">{headline}</h2>

      <p className="mt-2 flex items-center gap-2 text-sm text-zinc-400">
        {status.phase === "rendering" ? (
          status.renderTotal ? (
            `Rendering slide ${status.renderCurrent ?? 1} of ${status.renderTotal} in your browser`
          ) : (
            "Preparing slides…"
          )
        ) : (
          <>
            <Loader2 size={14} className="animate-spin text-indigo-300" />
            {STAGES[stage]}
          </>
        )}
      </p>

      {/* Smooth overall progress bar */}
      <div className="mt-6 w-full space-y-2">
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <span>
            {status.totalBatches > 1
              ? `Batch ${status.batchIndex} / ${status.totalBatches}`
              : status.phase === "rendering"
                ? "Rendering"
                : "Analyzing"}
          </span>
          <span className="font-mono text-zinc-400">{overallPercent}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
            initial={{ width: "2%" }}
            animate={{ width: `${overallPercent}%` }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
        </div>
      </div>

      {/* Per-batch status pills for multi-batch decks */}
      {status.totalBatches > 1 && (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {Array.from({ length: status.totalBatches }, (_, i) => {
            const idx = i + 1;
            const done = idx <= status.completedBatches;
            const active = idx === status.batchIndex;
            return (
              <span
                key={idx}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${
                  done
                    ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                    : active
                      ? "border-indigo-400/50 bg-indigo-500/15 text-indigo-100"
                      : "border-white/10 bg-white/[0.03] text-zinc-500"
                }`}
              >
                {done && <Check size={11} />}
                Batch {idx}
              </span>
            );
          })}
        </div>
      )}

      <p className="mt-5 text-xs text-zinc-600">
        {status.totalBatches > 1
          ? "Batch 1 opens in ~10–20s — remaining batches finish loading in the background."
          : "This usually takes 10–20 seconds."}
      </p>

      <button
        type="button"
        onClick={onCancel}
        className="mt-7 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300 transition hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-200"
      >
        <X size={14} /> Cancel
      </button>
    </div>
  );
}
