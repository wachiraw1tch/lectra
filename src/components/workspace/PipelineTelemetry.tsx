"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Clock,
  Coins,
  Cpu,
  Eye,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import type { LessonPipelineTelemetry } from "@/types/lesson";

function fmtDuration(ms?: number): string {
  if (ms === undefined || ms === null || Number.isNaN(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function fmtTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}

function fmtUsd(usd: number): string {
  if (usd <= 0) return "$0.0000";
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(3)}`;
}

function fmtThb(thb: number): string {
  if (thb <= 0) return "฿0.00";
  if (thb < 0.1) return `฿${thb.toFixed(3)}`;
  return `฿${thb.toFixed(2)}`;
}

export function PipelineTelemetry({
  telemetry,
  isUpdating = false,
}: {
  telemetry?: LessonPipelineTelemetry;
  isUpdating?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!telemetry) return null;

  const totalSlides = telemetry.visionSlidesCount + telemetry.textOnlySlidesCount;
  const visionSavingsPct =
    totalSlides > 0 ? Math.round((telemetry.textOnlySlidesCount / totalSlides) * 100) : 0;
  const savedVisionTokens = telemetry.textOnlySlidesCount * 258;
  const visionRatioPct =
    totalSlides > 0 ? Math.round((telemetry.visionSlidesCount / totalSlides) * 100) : 0;
  const modelEntries = Object.entries(telemetry.modelsUsed ?? {}).sort((a, b) => b[1] - a[1]);

  const pillBadge = isUpdating
    ? "Streaming…"
    : telemetry.cacheHit
      ? "Cached · 0ms"
      : `${fmtDuration(telemetry.timeToFirstBatchMs)} TTFB`;

  return (
    <div
      ref={rootRef}
      className="lectra-no-print fixed bottom-5 right-5 z-40 flex flex-col items-end print:hidden"
    >
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Pipeline telemetry details"
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="lectra-card mb-2.5 w-[min(92vw,392px)] overflow-hidden rounded-2xl border border-[var(--border-card)]"
            style={{ boxShadow: "0 12px 32px -8px rgba(26, 26, 25, 0.18)" }}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-divider)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Activity size={15} style={{ color: "var(--accent)" }} />
                <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  Pipeline Telemetry
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                  style={
                    telemetry.cacheHit
                      ? {
                          borderColor: "var(--success-border)",
                          backgroundColor: "var(--success-soft)",
                          color: "var(--success-ink)",
                        }
                      : isUpdating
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
                  {telemetry.cacheHit ? (
                    <>
                      <HardDrive size={10} />
                      Cache Hit
                    </>
                  ) : isUpdating ? (
                    "Streaming"
                  ) : (
                    "Live Run"
                  )}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close pipeline telemetry"
                className="rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
              >
                <X size={14} />
              </button>
            </div>

            <div className="space-y-4 p-4 text-xs">
              {/* Latency Metrics */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.11em] text-[var(--text-muted)]">
                  <Clock size={12} />
                  Latency
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <MetricTile
                    label="First Batch"
                    value={telemetry.cacheHit ? "0ms" : fmtDuration(telemetry.timeToFirstBatchMs)}
                    sub={
                      telemetry.cacheHit && telemetry.timeToFirstBatchMs > 0
                        ? `orig ${fmtDuration(telemetry.timeToFirstBatchMs)}`
                        : undefined
                    }
                  />
                  <MetricTile
                    label="Pass 0 Outline"
                    value={
                      telemetry.outlineLatencyMs !== undefined
                        ? fmtDuration(telemetry.outlineLatencyMs)
                        : "—"
                    }
                  />
                  <MetricTile
                    label="Total Time"
                    value={telemetry.cacheHit ? "0ms" : fmtDuration(telemetry.totalLatencyMs)}
                    sub={
                      telemetry.cacheHit && telemetry.totalLatencyMs > 0
                        ? `orig ${fmtDuration(telemetry.totalLatencyMs)}`
                        : undefined
                    }
                  />
                </div>
              </div>

              {/* Smart Vision Routing Savings */}
              {totalSlides > 0 && (
                <div className="lectra-inset rounded-xl border border-[var(--border-subtle)] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      <Eye size={13} style={{ color: "var(--accent)" }} />
                      Smart Vision Routing
                    </span>
                    <span
                      className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        borderColor: "var(--success-border)",
                        backgroundColor: "var(--success-soft)",
                        color: "var(--success-ink)",
                      }}
                    >
                      {visionSavingsPct}% vision saved
                    </span>
                  </div>

                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-progress-track)]">
                    {visionRatioPct > 0 && (
                      <div
                        className="h-full"
                        style={{
                          width: `${visionRatioPct}%`,
                          backgroundColor: "var(--accent)",
                        }}
                      />
                    )}
                    {100 - visionRatioPct > 0 && (
                      <div
                        className="h-full"
                        style={{
                          width: `${100 - visionRatioPct}%`,
                          backgroundColor: "var(--success)",
                        }}
                      />
                    )}
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>
                      <strong className="font-mono text-[var(--text-primary)]">
                        {telemetry.visionSlidesCount}
                      </strong>{" "}
                      visual ·{" "}
                      <strong className="font-mono text-[var(--text-primary)]">
                        {telemetry.textOnlySlidesCount}
                      </strong>{" "}
                      text-only
                    </span>
                    {savedVisionTokens > 0 && (
                      <span className="font-mono text-[var(--text-muted)]">
                        ~{fmtTokens(savedVisionTokens)} tok saved
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Resilience & Auto-Heal */}
              <div className="grid grid-cols-2 gap-2">
                <div className="lectra-inset rounded-xl border border-[var(--border-subtle)] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <ShieldCheck size={12} style={{ color: "var(--success)" }} />
                    Auto-Healed
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {telemetry.healedIssuesCount === 0
                      ? "0 (clean)"
                      : `${telemetry.healedIssuesCount} fixed`}
                  </div>
                </div>

                <div className="lectra-inset rounded-xl border border-[var(--border-subtle)] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <RefreshCw size={12} style={{ color: "var(--info)" }} />
                    Fallbacks / Retries
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {telemetry.fallbackCount} / {telemetry.retryCount}
                  </div>
                </div>
              </div>

              {/* Models Used */}
              {modelEntries.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.11em] text-[var(--text-muted)]">
                    <Cpu size={12} />
                    Models Used
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {modelEntries.map(([model, count]) => (
                      <span
                        key={model}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-pill-muted)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)]"
                      >
                        <span>{model}</span>
                        <span className="text-[var(--text-muted)]">×{count}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Tokens & Estimated Cost Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-divider)] pt-3">
                <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <Coins size={13} style={{ color: "var(--warning)" }} />
                  <span className="font-mono text-[11px]">
                    {fmtTokens(telemetry.inputTokens)} in · {fmtTokens(telemetry.outputTokens)} out
                  </span>
                </div>
                <div className="text-right font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {telemetry.cacheHit ? (
                    <span style={{ color: "var(--success-ink)" }}>$0.0000 (cached)</span>
                  ) : (
                    <span>
                      ~{fmtUsd(telemetry.estimatedCostUsd)}{" "}
                      <span className="font-normal text-[var(--text-muted)]">
                        ({fmtThb(telemetry.estimatedCostThb)})
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Understated Editorial Pill Trigger */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Toggle pipeline telemetry stats"
        className="lectra-card inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border-strong)] hover:text-[var(--text-primary)]"
      >
        <span
          className={`h-2 w-2 rounded-full ${isUpdating ? "animate-pulse" : ""}`}
          style={{
            backgroundColor: isUpdating ? "var(--accent)" : "var(--success)",
          }}
        />
        <span className="font-semibold text-[var(--text-primary)]">Pipeline Stats</span>
        <span className="hidden h-3 w-px bg-[var(--border-strong)] sm:inline-block" />
        <span className="hidden font-mono text-[11px] text-[var(--text-muted)] sm:inline">
          {pillBadge}
        </span>
      </button>
    </div>
  );
}

function MetricTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="lectra-inset rounded-xl border border-[var(--border-subtle)] px-2.5 py-2">
      <div className="text-[10px] font-medium text-[var(--text-muted)]">{label}</div>
      <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
        {value}
      </div>
      {sub && <div className="font-mono text-[10px] text-[var(--text-muted)]">{sub}</div>}
    </div>
  );
}
