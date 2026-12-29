"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, Sparkles, X } from "lucide-react";

const STAGES = [
  "Reading slides, text & diagrams",
  "Identifying prerequisite gaps",
  "Writing explanations & worked examples",
  "Designing interactive visualizers",
  "Composing active recall quizzes",
];

export interface GenerationStatus {
  phase: "planning" | "rendering" | "analyzing";
  batchIndex: number;
  totalBatches: number;
  pageStart: number;
  pageEnd: number;
  renderCurrent?: number;
  renderTotal?: number;
  completedBatches: number;
  visionSlidesCount?: number;
  textOnlySlidesCount?: number;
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
  const [elapsedSec, setElapsedSec] = useState(0);
  const stage = anim.key === animKey ? anim.stage : 0;
  const simFraction = anim.key === animKey ? anim.simFraction : 0;

  useEffect(() => {
    const t = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (status.phase !== "analyzing") return;
    const stageTimer = setInterval(() => {
      setAnim((prev) => ({
        key: animKey,
        stage: Math.min((prev.key === animKey ? prev.stage : 0) + 1, STAGES.length - 1),
        simFraction: prev.key === animKey ? prev.simFraction : 0,
      }));
    }, 4500);
    const barTimer = setInterval(() => {
      setAnim((prev) => {
        const curFrac = prev.key === animKey ? prev.simFraction : 0;
        return {
          key: animKey,
          stage: prev.key === animKey ? prev.stage : 0,
          simFraction: curFrac + (0.94 - curFrac) * 0.08,
        };
      });
    }, 800);
    return () => {
      clearInterval(stageTimer);
      clearInterval(barTimer);
    };
  }, [status.phase, animKey]);

  const renderRatio =
    status.renderTotal && status.renderTotal > 0
      ? (status.renderCurrent ?? 0) / status.renderTotal
      : 0;
  // Track Batch 1 progress directly (0% -> 95%) since Batch 1 opens the workspace immediately.
  const batchPercent = Math.min(
    95,
    Math.max(
      4,
      Math.round(
        (status.phase === "planning"
          ? 0.08
          : status.phase === "rendering"
            ? 0.1 + renderRatio * 0.14
            : 0.24 + simFraction * 0.76) * 100,
      ),
    ),
  );

  const rangeText =
    status.pageStart === status.pageEnd
      ? `slide ${status.pageStart}`
      : `slides ${status.pageStart}–${status.pageEnd}`;
  const batchSuffix =
    status.phase !== "planning" && status.totalBatches > 1
      ? ` · Batch ${status.batchIndex} of ${status.totalBatches}`
      : "";

  const headline =
    status.phase === "planning"
      ? `Mapping topics across ${rangeText}`
      : status.phase === "rendering"
        ? `Rendering ${rangeText}`
        : `Building lesson for ${rangeText}`;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center px-5 py-16 md:py-24">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="lectra-card w-full rounded-3xl border border-[var(--border-card)] p-7 text-center sm:p-9"
      >
        {/* Animated emblem */}
        <div className="relative mx-auto mb-6 flex h-16 w-16 items-center justify-center">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 10, ease: "linear" }}
            className="absolute inset-0 rounded-2xl border"
            style={{
              borderColor: "var(--accent-border)",
              backgroundColor: "var(--accent-soft)",
            }}
          />
          <div
            className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
            style={{ color: "var(--accent)", boxShadow: "var(--shadow-control)" }}
          >
            <Sparkles size={22} />
          </div>
        </div>

        <div
          className="text-xs font-semibold uppercase tracking-[0.14em]"
          style={{ color: "var(--accent-ink)" }}
        >
          {status.phase === "planning"
            ? "Pass 0 · Semantic Outline"
            : status.phase === "rendering"
              ? "Preparing slides"
              : "AI Tutor Engine"}
          {batchSuffix}
        </div>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {headline}
        </h2>

        {status.visionSlidesCount !== undefined && status.textOnlySlidesCount !== undefined && (
          <div className="mt-3 flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-muted)] px-3 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
              Smart Vision: {status.visionSlidesCount} visual · {status.textOnlySlidesCount}{" "}
              text-only
            </span>
          </div>
        )}

        {/* Progress Bar */}
        <div className="mt-6 space-y-2 text-left">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span className="truncate">
              {status.phase === "planning"
                ? "Scanning slide text & visuals, planning topic boundaries…"
                : status.phase === "rendering"
                  ? status.renderTotal
                    ? `Rendering slide ${status.renderCurrent ?? 1} of ${status.renderTotal}`
                    : "Extracting text & images…"
                  : STAGES[stage]}
            </span>
            <span className="flex shrink-0 items-center gap-2 font-mono">
              <span className="text-[var(--text-muted)]">{elapsedSec}s</span>
              <span className="font-semibold" style={{ color: "var(--accent-ink)" }}>
                {batchPercent}%
              </span>
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-progress-track)]">
            <motion.div
              className="h-full rounded-full"
              style={{ background: "var(--progress-fill)" }}
              initial={{ width: "4%" }}
              animate={{ width: `${batchPercent}%` }}
              transition={{ duration: 0.45, ease: "easeOut" }}
            />
          </div>
        </div>

        {/* Multi-step pipeline list */}
        <div className="lectra-inset mt-6 space-y-2.5 rounded-2xl border border-[var(--border-subtle)] p-4 text-left">
          {STAGES.map((label, i) => {
            const isDone = status.phase === "analyzing" && i < stage;
            const isActive = status.phase === "analyzing" && i === stage;
            return (
              <div key={label} className="flex items-center gap-3 text-xs sm:text-sm">
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                  style={
                    isDone
                      ? {
                          borderColor: "var(--success-border)",
                          backgroundColor: "var(--success-soft)",
                          color: "var(--success)",
                        }
                      : isActive
                        ? {
                            borderColor: "var(--accent-border-strong)",
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }
                        : {
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-card)",
                            color: "var(--text-muted)",
                          }
                  }
                >
                  {isDone ? (
                    <Check size={11} strokeWidth={2.5} />
                  ) : isActive ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-50" />
                  )}
                </span>
                <span
                  className={
                    isActive
                      ? "font-medium text-[var(--text-primary)]"
                      : isDone
                        ? "text-[var(--text-secondary)]"
                        : "text-[var(--text-muted)]"
                  }
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Batch pills */}
        {status.totalBatches > 1 && (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {Array.from({ length: status.totalBatches }, (_, i) => {
              const idx = i + 1;
              const done = idx <= status.completedBatches;
              const active = idx === status.batchIndex;
              return (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs"
                  style={
                    done
                      ? {
                          borderColor: "var(--success-border)",
                          backgroundColor: "var(--success-soft)",
                          color: "var(--success-ink)",
                        }
                      : active
                        ? {
                            borderColor: "var(--accent-border-strong)",
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent-ink)",
                          }
                        : {
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-pill-muted)",
                            color: "var(--text-muted)",
                          }
                  }
                >
                  {done && <Check size={11} />}
                  Batch {idx}
                </span>
              );
            })}
          </div>
        )}

        <p className="mt-5 text-xs text-[var(--text-muted)]">
          {elapsedSec >= 25
            ? "Still working — automatically switching to a backup model if Gemini is busy."
            : status.totalBatches > 1
              ? "Batch 1 opens as soon as it's ready — remaining batches load quietly in the background."
              : "This usually takes 10–25 seconds."}
        </p>

        <button
          type="button"
          onClick={onCancel}
          className="mt-6 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-ink)]"
        >
          <X size={14} /> Cancel generation
        </button>
      </motion.div>
    </div>
  );
}
