"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import type { StepFlowVisualSpec } from "@/types/lesson";
import { cleanMathText, InlineRich } from "@/components/ui/RichText";
import { resolveNodeIcon } from "@/lib/visuals/nodeIcons";

const READY_HOLD_MS = 1800; // Brief clear pause showing packet ready at Sender before sending
const TRANSIT_DURATION_S = 0.9; // Smooth single glide from Sender -> Receiver
const TRANSIT_DURATION_MS = Math.round(TRANSIT_DURATION_S * 1000);
const TRANSIT_HOLD_MS = 2700; // 900ms glide + 1.8s hold anchored at Receiver
const FINAL_FRAME_SETTLE_MS = 1000; // Let final glide complete, then stop on the last frame

type FramePhase = "ready" | "transit" | "local";

interface DisplayFrame {
  sourceStepIndex: number;
  phase: FramePhase;
  step: StepFlowVisualSpec["steps"][number];
}

const SUBSCRIPT_DIGITS: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
};

function normalizeForBadge(raw: string): string {
  return cleanMathText(raw)
    .replace(/[₀-₉]/g, (ch) => SUBSCRIPT_DIGITS[ch] ?? ch)
    .replace(/[()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function firstGraphemes(text: string, max: number): string {
  const compact = text.replace(/\s+/g, "");
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(seg.segment(compact), (s) => s.segment)
      .slice(0, max)
      .join("");
  }
  return Array.from(compact).slice(0, max).join("");
}

function deriveSingleBadge(rawLabel: string): string {
  const clean = normalizeForBadge(rawLabel);
  if (!clean) return "NODE";

  if (/^[A-Za-z0-9/+-]{1,4}$/.test(clean)) return clean.toUpperCase();
  if (/\bI\/O\b/i.test(clean)) return "I/O";

  const numberedId = /\b([A-Za-z]{1,2})[_\s-]?(\d{1,2})\b/.exec(clean);
  if (numberedId) return `${numberedId[1].toUpperCase()}${numberedId[2]}`;

  const wordNum = /\b([A-Za-z])[A-Za-z]*\s+#?(\d{1,2})\b/.exec(clean);
  if (wordNum) return `${wordNum[1].toUpperCase()}${wordNum[2]}`;

  const acronym = /\b([A-Z]{2,4})\b/.exec(clean);
  if (acronym) return acronym[1];

  const latinWords = clean.match(/[A-Za-z]+/g);
  if (latinWords && latinWords.length > 0) {
    if (latinWords.length === 1) return latinWords[0].slice(0, 4).toUpperCase();
    return latinWords
      .slice(0, 4)
      .map((w) => w[0].toUpperCase())
      .join("");
  }
  return firstGraphemes(clean, 3);
}

/** Computes distinct short badges (up to 4 chars) for fallback & duplicate-icon corner tags. */
function deriveNodeBadges(nodes: StepFlowVisualSpec["nodes"]): string[] {
  const base = nodes.map((n) => deriveSingleBadge(n.label));
  const counts = new Map<string, number>();
  for (const b of base) counts.set(b, (counts.get(b) ?? 0) + 1);

  const seen = new Map<string, number>();
  return base.map((b) => {
    if ((counts.get(b) ?? 0) <= 1) return b;
    const next = (seen.get(b) ?? 0) + 1;
    seen.set(b, next);
    const stem = b.length >= 4 ? b.slice(0, 3) : b;
    return `${stem}${next}`;
  });
}

/** Expands each transfer step (from !== to) into 2 explicit frames: Ready at Origin -> In Transit to Destination. */
function buildDisplayFrames(steps: StepFlowVisualSpec["steps"]): DisplayFrame[] {
  const out: DisplayFrame[] = [];
  steps.forEach((step, sourceStepIndex) => {
    const isTransfer = Boolean(step.targetNodeId && step.targetNodeId !== step.activeNodeId);
    if (isTransfer) {
      out.push({ sourceStepIndex, phase: "ready", step });
      out.push({ sourceStepIndex, phase: "transit", step });
    } else {
      out.push({ sourceStepIndex, phase: "local", step });
    }
  });
  return out;
}

export function StepFlowVisual({ spec }: { spec: StepFlowVisualSpec }) {
  const frames = useMemo(() => buildDisplayFrames(spec.steps), [spec.steps]);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [arrivedFrameIdx, setArrivedFrameIdx] = useState<number | null>(null);

  const totalFrames = frames.length;
  const safeIdx = Math.min(frameIdx, Math.max(totalFrames - 1, 0));
  const frame = frames[safeIdx];
  const { step, phase } = frame;
  const n = spec.nodes.length;
  const isFinalFrame = safeIdx >= totalFrames - 1;
  const isTransit = phase === "transit";
  const isReady = phase === "ready";
  const hasArrived = isTransit && arrivedFrameIdx === safeIdx;

  const { badges, resolvedIcons, sharedIcons } = useMemo(() => {
    const nodeBadges = deriveNodeBadges(spec.nodes);
    const icons = spec.nodes.map((node) => resolveNodeIcon(node.icon, node.label, node.role));
    const iconCounts = new Map<LucideIcon, number>();
    for (const ic of icons) {
      if (ic) iconCounts.set(ic, (iconCounts.get(ic) ?? 0) + 1);
    }
    const shared = new Set<LucideIcon>();
    for (const [ic, count] of iconCounts.entries()) {
      if (count > 1) shared.add(ic);
    }
    return { badges: nodeBadges, resolvedIcons: icons, sharedIcons: shared };
  }, [spec.nodes]);

  // Mark arrival once the single-shot transit glide finishes on a transit frame.
  useEffect(() => {
    if (!isTransit) return;
    const arriveTimer = setTimeout(() => {
      setArrivedFrameIdx(safeIdx);
    }, TRANSIT_DURATION_MS);
    return () => clearTimeout(arriveTimer);
  }, [isTransit, safeIdx]);

  // Sequential frame-by-frame playback: stops cleanly on the final frame without snapping back.
  useEffect(() => {
    if (!playing) return;
    if (safeIdx >= totalFrames - 1) {
      const settleTimer = setTimeout(() => setPlaying(false), FINAL_FRAME_SETTLE_MS);
      return () => clearTimeout(settleTimer);
    }
    const delay = phase === "ready" ? READY_HOLD_MS : TRANSIT_HOLD_MS;
    const advanceTimer = setTimeout(() => {
      setFrameIdx((current) => Math.min(current + 1, totalFrames - 1));
    }, delay);
    return () => clearTimeout(advanceTimer);
  }, [playing, safeIdx, totalFrames, phase]);

  const indexOfNode = (id?: string) => Math.max(spec.nodes.findIndex((x) => x.id === id), 0);
  const posNum = (nodeIndex: number) => ((nodeIndex + 0.5) / Math.max(n, 1)) * 100;
  const labelOf = (id?: string) =>
    cleanMathText(spec.nodes.find((x) => x.id === id)?.label ?? id ?? "");

  const fromNodeIdx = indexOfNode(step.activeNodeId);
  const toNodeIdx = step.targetNodeId ? indexOfNode(step.targetNodeId) : fromNodeIdx;
  const fromPct = posNum(fromNodeIdx);
  const toPct = posNum(toNodeIdx);
  const goingRight = toNodeIdx >= fromNodeIdx;
  const minSpanIdx = Math.min(fromNodeIdx, toNodeIdx);
  const maxSpanIdx = Math.max(fromNodeIdx, toNodeIdx);
  const spanDistance = Math.max(Math.abs(toNodeIdx - fromNodeIdx), 1);
  const segLeft = Math.min(fromPct, toPct);
  const segWidth = Math.abs(toPct - fromPct);

  const fromLabel = labelOf(step.activeNodeId);
  const toLabel = step.targetNodeId ? labelOf(step.targetNodeId) : "";

  const jumpToFrame = (nextIdx: number) => {
    setPlaying(false);
    setArrivedFrameIdx(null);
    setFrameIdx(Math.max(0, Math.min(nextIdx, totalFrames - 1)));
  };

  const handleNodeClick = (nodeId: string) => {
    const matchAfter = frames.findIndex(
      (f, i) => i > safeIdx && f.phase !== "transit" && f.step.activeNodeId === nodeId,
    );
    if (matchAfter >= 0) {
      jumpToFrame(matchAfter);
      return;
    }
    const firstMatch = frames.findIndex(
      (f) => f.phase !== "transit" && f.step.activeNodeId === nodeId,
    );
    if (firstMatch >= 0 && firstMatch !== safeIdx) {
      jumpToFrame(firstMatch);
    }
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (isFinalFrame) {
      setArrivedFrameIdx(null);
      setFrameIdx(0);
    }
    setPlaying(true);
  };

  // Visibility-aware Space shortcut: plays/pauses StepFlow only when visible in viewport.
  const stageRef = useRef<HTMLDivElement>(null);
  const togglePlayRef = useRef(togglePlay);
  useEffect(() => {
    togglePlayRef.current = togglePlay;
  });

  useEffect(() => {
    const isInteractive = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.isContentEditable) return true;
      return Boolean(
        el.closest("input, textarea, select, button, a, [role='button'], [contenteditable='true']"),
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.repeat) return;
      if (isInteractive(e.target) || isInteractive(document.activeElement)) return;

      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const visible = rect.height > 0 && rect.bottom > 64 && rect.top < window.innerHeight - 40;
      if (!visible) return;

      e.preventDefault();
      togglePlayRef.current();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div ref={stageRef} className="space-y-5">
      {/* Interactive Stage Canvas */}
      <div className="lectra-stage-grid relative w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] px-4 pb-7 pt-20">
        <div className="relative flex w-full items-start justify-evenly">
          {/* Base connector rail kept strictly at z-0 behind opaque z-10 node icon boxes */}
          <div
            className="pointer-events-none absolute top-8 z-0 h-[2px] rounded-full"
            style={{
              left: `${50 / Math.max(n, 1)}%`,
              right: `${50 / Math.max(n, 1)}%`,
              backgroundColor: "var(--step-rail)",
            }}
          />

          {/* Illuminated directional edge + arrowhead (strictly z-0 so it never bleeds behind icons) */}
          {isTransit && (
            <motion.div
              key={`edge-${safeIdx}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none absolute top-8 z-0"
              style={{ left: `${segLeft}%`, width: `${segWidth}%` }}
            >
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: TRANSIT_DURATION_S, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  transformOrigin: goingRight ? "left center" : "right center",
                  background: goingRight ? "var(--step-edge-right)" : "var(--step-edge-left)",
                  boxShadow: "var(--step-edge-shadow)",
                }}
                className="h-[2.5px] w-full rounded-full"
              />

              {/* Crisp directional chevron pointing into Receiver (offset cleanly outside 64px box) */}
              <motion.span
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.3, duration: 0.25 }}
                style={{
                  ...(goingRight ? { right: 40 } : { left: 40 }),
                  backgroundColor: "var(--step-chevron-bg)",
                  borderColor: "var(--step-chevron-border)",
                  color: "var(--step-chevron-text)",
                  boxShadow: "var(--step-chevron-shadow)",
                }}
                className="absolute top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border"
              >
                {goingRight ? (
                  <ChevronRight size={13} strokeWidth={2.75} />
                ) : (
                  <ChevronLeft size={13} strokeWidth={2.75} />
                )}
              </motion.span>
            </motion.div>
          )}

          {spec.nodes.map((node, nodeIdx) => {
            const isSender = node.id === step.activeNodeId;
            const isReceiver = isTransit && node.id === step.targetNodeId && !isSender;
            const isVia = isTransit && nodeIdx > minSpanIdx && nodeIdx < maxSpanIdx;
            const viaFraction = isVia ? Math.abs(nodeIdx - fromNodeIdx) / spanDistance : 0;
            const viaPulseDelay = viaFraction * TRANSIT_DURATION_S * 0.55;

            const Icon = resolvedIcons[nodeIdx];
            const badge = badges[nodeIdx];
            const showCornerTag = Boolean(Icon && sharedIcons.has(Icon));

            const boxStyle = isSender
              ? {
                  borderColor: "var(--step-sender-border)",
                  color: "var(--step-sender-text)",
                  boxShadow: "var(--step-sender-shadow)",
                }
              : isReceiver
                ? {
                    borderColor: "var(--step-receiver-border)",
                    color: "var(--step-receiver-text)",
                    boxShadow: "var(--step-receiver-shadow)",
                  }
                : isVia
                  ? {
                      borderColor: "var(--step-via-border)",
                      color: "var(--step-via-text)",
                      boxShadow: "var(--step-via-shadow)",
                    }
                  : {
                      borderColor: "var(--border-strong)",
                      color: "var(--text-secondary)",
                      boxShadow: "var(--step-idle-shadow)",
                    };

            const innerTintStyle = isSender
              ? { background: "var(--step-sender-tint)" }
              : isReceiver
                ? { background: "var(--step-receiver-tint)" }
                : isVia
                  ? { background: "var(--step-via-tint)" }
                  : { background: "var(--bg-node-idle)" };

            const cornerStyle = isSender
              ? {
                  borderColor: "var(--step-sender-corner-border)",
                  backgroundColor: "var(--step-sender-corner-bg)",
                  color: "var(--step-sender-corner-text)",
                }
              : isReceiver
                ? {
                    borderColor: "var(--step-receiver-corner-border)",
                    backgroundColor: "var(--step-receiver-corner-bg)",
                    color: "var(--step-receiver-corner-text)",
                  }
                : isVia
                  ? {
                      borderColor: "var(--step-via-tag-border)",
                      backgroundColor: "var(--step-via-tag-bg)",
                      color: "var(--step-via-tag-text)",
                    }
                  : {
                      borderColor: "var(--border-strong)",
                      backgroundColor: "var(--bg-card)",
                      color: "var(--text-secondary)",
                    };

            return (
              <button
                key={node.id}
                type="button"
                onClick={() => handleNodeClick(node.id)}
                className="group relative z-10 flex flex-1 flex-col items-center gap-2 px-2"
              >
                {/* Solid opaque base (--bg-node: #FFFFFF in Paper, #0B0D15 in Midnight) at z-10 guarantees z-0 rails never bleed behind icons */}
                <motion.div
                  key={isVia ? `via-${node.id}-${safeIdx}` : `node-${node.id}`}
                  animate={
                    isVia
                      ? { scale: [1, 1.07, 1.02] }
                      : { scale: isSender ? 1.08 : isReceiver ? 1.05 : 1 }
                  }
                  transition={
                    isVia
                      ? { duration: 0.55, delay: viaPulseDelay, ease: "easeOut" }
                      : { type: "spring", stiffness: 340, damping: 24 }
                  }
                  style={{
                    backgroundColor: "var(--bg-node)",
                    ...boxStyle,
                  }}
                  className={`relative z-10 flex h-16 items-center justify-center rounded-2xl border-[1.5px] transition-[box-shadow,border-color,color] duration-200 ${
                    Icon
                      ? "w-16"
                      : "min-w-16 whitespace-nowrap px-3.5 font-mono text-base font-semibold tracking-tight"
                  }`}
                >
                  {/* Opaque-backed inner tint layer so z-0 track never shows through translucent tints */}
                  <span
                    aria-hidden
                    style={innerTintStyle}
                    className="pointer-events-none absolute inset-0 rounded-[14px] transition-colors duration-200"
                  />

                  <span className="relative z-10 flex items-center justify-center">
                    {Icon ? (
                      <Icon className="h-7 w-7 transition-colors duration-200" strokeWidth={1.75} />
                    ) : (
                      badge
                    )}
                  </span>

                  {showCornerTag && (
                    <span
                      style={cornerStyle}
                      className="absolute -right-2 -top-2 z-20 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none shadow-sm transition-colors duration-200"
                    >
                      {badge}
                    </span>
                  )}
                </motion.div>

                {/* Fixed-height Sender / VIA / Receiver indicator slot */}
                <div className="flex h-5 items-center justify-center">
                  {isSender && (
                    <span
                      style={{
                        borderColor: "var(--step-sender-tag-border)",
                        backgroundColor: "var(--step-sender-tag-bg)",
                        color: "var(--step-sender-tag-text)",
                      }}
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: "var(--step-sender-dot)" }}
                      />
                      {phase === "local" ? "Active" : "Sender"}
                    </span>
                  )}
                  {isVia && (
                    <motion.span
                      key={`via-tag-${node.id}-${safeIdx}`}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: viaPulseDelay, duration: 0.25 }}
                      style={{
                        borderColor: "var(--step-via-tag-border)",
                        backgroundColor: "var(--step-via-tag-bg)",
                        color: "var(--step-via-tag-text)",
                      }}
                      className="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider"
                    >
                      VIA
                    </motion.span>
                  )}
                  {isReceiver && (
                    <span
                      style={{
                        borderColor: "var(--step-receiver-tag-border)",
                        backgroundColor: "var(--step-receiver-tag-bg)",
                        color: "var(--step-receiver-tag-text)",
                      }}
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                    >
                      Receiver
                    </span>
                  )}
                </div>

                <span
                  className="study-node-label text-center font-semibold transition-colors"
                  style={{
                    color: isSender
                      ? "var(--text-primary)"
                      : isReceiver
                        ? "var(--step-receiver-text)"
                        : isVia
                          ? "var(--step-via-text)"
                          : "var(--text-primary)",
                  }}
                >
                  {cleanMathText(node.label)}
                </span>
                <span
                  className="study-node-sublabel text-center font-medium"
                  style={{ color: "var(--step-sublabel)" }}
                >
                  {cleanMathText(node.role)}
                </span>
              </button>
            );
          })}

          {/* Packet pill: Frame A rests cleanly above Sender; Frame B glides once from Sender -> Receiver and anchors there */}
          {step.packetLabel && (
            <motion.div
              key={`packet-${safeIdx}`}
              initial={
                isTransit
                  ? { left: `${fromPct}%`, opacity: 1, scale: 1 }
                  : { left: `${fromPct}%`, opacity: 0, scale: 0.9 }
              }
              animate={{
                left: isTransit ? `${toPct}%` : `${fromPct}%`,
                opacity: 1,
                scale: 1,
              }}
              transition={
                isTransit
                  ? { duration: TRANSIT_DURATION_S, ease: [0.22, 1, 0.36, 1] }
                  : { duration: 0.28, ease: "easeOut" }
              }
              className="pointer-events-none absolute -top-13 z-20 -translate-x-1/2"
            >
              <div
                style={{
                  background: isTransit
                    ? "var(--step-packet-transit-bg)"
                    : "var(--step-packet-ready-bg)",
                  borderColor: isTransit
                    ? "var(--step-packet-transit-border)"
                    : "var(--step-packet-ready-border)",
                  boxShadow: "var(--step-packet-shadow)",
                }}
                className="study-badge inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1 font-mono font-semibold text-[var(--text-on-accent)]"
              >
                {isTransit && !goingRight && (
                  <ArrowLeft size={14} strokeWidth={2.5} className="shrink-0" />
                )}
                <span>{cleanMathText(step.packetLabel)}</span>
                {isTransit && goingRight && (
                  <ArrowRight size={14} strokeWidth={2.5} className="shrink-0" />
                )}
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Step Explanation Card (keyed on sourceStepIndex so body stays rock-steady between Ready -> Transit) */}
      <AnimatePresence mode="wait">
        <motion.div
          key={frame.sourceStepIndex}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22 }}
          className="lectra-inset relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] p-5 pl-6 lg:p-6 lg:pl-7"
        >
          <span
            aria-hidden
            style={{
              background: isTransit
                ? "var(--step-explain-bar-transit)"
                : "var(--step-explain-bar-ready)",
            }}
            className="absolute bottom-0 left-0 top-0 w-1 transition-colors duration-300"
          />

          <div className="mb-2 flex flex-wrap items-center gap-2.5">
            <span
              className="study-badge font-mono font-semibold uppercase tracking-wider"
              style={{ color: "var(--accent-ink)" }}
            >
              Step {safeIdx + 1} / {totalFrames}
            </span>

            {isReady && (
              <span
                style={{
                  borderColor: "var(--step-sender-tag-border)",
                  backgroundColor: "var(--step-sender-tag-bg)",
                  color: "var(--step-sender-tag-text)",
                }}
                className="study-badge inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-medium"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: "var(--step-sender-dot)" }}
                />
                เตรียมที่ {fromLabel}
              </span>
            )}

            {isTransit && (
              <span
                style={
                  hasArrived
                    ? {
                        borderColor: "var(--success-border)",
                        backgroundColor: "var(--success-soft)",
                        color: "var(--success-ink)",
                      }
                    : {
                        borderColor: "var(--step-sender-tag-border)",
                        backgroundColor: "var(--step-sender-tag-bg)",
                        color: "var(--step-sender-tag-text)",
                      }
                }
                className="study-badge inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-medium transition-colors duration-300"
              >
                {hasArrived ? (
                  <Check
                    size={13}
                    strokeWidth={2.75}
                    className="shrink-0"
                    style={{ color: "var(--success)" }}
                  />
                ) : (
                  <span
                    className="h-1.5 w-1.5 animate-pulse rounded-full"
                    style={{ backgroundColor: "var(--step-sender-dot)" }}
                  />
                )}
                {hasArrived ? "ส่งถึง:" : "กำลังส่ง:"} {fromLabel} → {toLabel}
              </span>
            )}

            {phase === "local" && (
              <span
                style={{
                  borderColor: "var(--step-sender-tag-border)",
                  backgroundColor: "var(--step-sender-tag-bg)",
                  color: "var(--step-sender-tag-text)",
                }}
                className="study-badge inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-medium"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: "var(--step-sender-dot)" }}
                />
                {fromLabel}
              </span>
            )}
          </div>

          <h4 className="study-heading font-semibold text-[var(--text-primary)]">
            {cleanMathText(step.title)}
          </h4>
          <p className="study-prose mt-2 text-[var(--text-primary)]">
            <InlineRich text={step.description} />
          </p>
        </motion.div>
      </AnimatePresence>

      {/* Tactile Playback Controls Bar */}
      <div className="lectra-inset lectra-no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] px-4 py-3 print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          {frames.map((f, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Go to step ${i + 1}`}
              onClick={() => jumpToFrame(i)}
              style={{
                background:
                  i === safeIdx
                    ? f.phase === "transit"
                      ? "var(--step-dot-active-transit)"
                      : "var(--step-dot-active)"
                    : i < safeIdx
                      ? "var(--step-dot-past)"
                      : "var(--step-dot-future)",
              }}
              className={`h-2 rounded-full transition-all duration-200 ${
                i === safeIdx ? "w-7" : "w-2 hover:opacity-80"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <CtrlBtn onClick={() => jumpToFrame(0)} disabled={safeIdx === 0} label="Reset">
            <RotateCcw size={15} />
          </CtrlBtn>
          <CtrlBtn
            onClick={() => jumpToFrame(safeIdx - 1)}
            disabled={safeIdx === 0}
            label="Prev"
          >
            <ChevronLeft size={15} />
          </CtrlBtn>
          <button
            type="button"
            onClick={togglePlay}
            title={playing ? "Pause (Space)" : isFinalFrame ? "Replay (Space)" : "Play (Space)"}
            className="lectra-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition active:scale-[0.98]"
          >
            {playing ? (
              <>
                <Pause size={15} />
                Pause
              </>
            ) : isFinalFrame ? (
              <>
                <RotateCcw size={15} />
                Replay
              </>
            ) : (
              <>
                <Play size={15} />
                Play
              </>
            )}
          </button>
          <CtrlBtn
            onClick={() => jumpToFrame(safeIdx + 1)}
            disabled={isFinalFrame}
            label="Next"
          >
            <ChevronRight size={15} />
          </CtrlBtn>
        </div>
      </div>
    </div>
  );
}

function CtrlBtn({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-[var(--border-subtle)] disabled:hover:bg-[var(--bg-card)]"
    >
      {children}
    </button>
  );
}
