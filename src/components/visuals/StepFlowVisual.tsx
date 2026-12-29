"use client";

import { useEffect, useMemo, useState } from "react";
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

  const trackGradient = goingRight
    ? "bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400/80"
    : "bg-gradient-to-l from-indigo-400 via-violet-400 to-emerald-400/80";

  return (
    <div className="space-y-5">
      {/* Interactive Stage Canvas */}
      <div className="lectra-stage-grid relative w-full overflow-hidden rounded-2xl border border-white/[0.08] px-4 pb-7 pt-20">
        <div className="relative flex w-full items-start justify-evenly">
          {/* Base connector rail kept strictly at z-0 behind opaque z-10 node icon boxes */}
          <div
            className="pointer-events-none absolute top-8 z-0 h-[2px] rounded-full bg-white/[0.1]"
            style={{ left: `${50 / Math.max(n, 1)}%`, right: `${50 / Math.max(n, 1)}%` }}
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
                style={{ transformOrigin: goingRight ? "left center" : "right center" }}
                className={`h-[2.5px] w-full rounded-full ${trackGradient} shadow-[0_0_12px_rgba(99,102,241,0.75)]`}
              />

              {/* Crisp directional chevron pointing into Receiver (offset cleanly outside 64px box) */}
              <motion.span
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.3, duration: 0.25 }}
                style={goingRight ? { right: 40 } : { left: 40 }}
                className="absolute top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border border-emerald-400/45 bg-[#0c1018] text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.5)]"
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

            // Solid opaque base (#0d0f18) guarantees the z-0 track stops cleanly at every box border.
            const borderAndText = isSender
              ? "border-indigo-400/85 text-indigo-50"
              : isReceiver
                ? "border-emerald-400/55 text-emerald-100"
                : isVia
                  ? "border-violet-400/40 text-violet-200/90"
                  : "border-white/[0.1] text-zinc-400 group-hover:border-white/25 group-hover:text-zinc-200";

            const innerTint = isSender
              ? "bg-gradient-to-b from-indigo-500/35 to-indigo-500/15"
              : isReceiver
                ? "bg-gradient-to-b from-emerald-500/20 to-emerald-500/[0.07]"
                : isVia
                  ? "bg-gradient-to-b from-violet-500/[0.16] to-violet-500/[0.05]"
                  : "bg-[#12141f] group-hover:bg-[#171a28]";

            const cornerTone = isSender
              ? "border-indigo-300/70 bg-indigo-500 text-white"
              : isReceiver
                ? "border-emerald-300/70 bg-emerald-500 text-zinc-950"
                : isVia
                  ? "border-violet-300/45 bg-violet-500/70 text-white"
                  : "border-white/15 bg-[#1b1f30] text-zinc-200";

            return (
              <button
                key={node.id}
                type="button"
                onClick={() => handleNodeClick(node.id)}
                className="group relative z-10 flex flex-1 flex-col items-center gap-2 px-2"
              >
                <motion.div
                  key={isVia ? `via-${node.id}-${safeIdx}` : `node-${node.id}`}
                  animate={
                    isVia
                      ? {
                          scale: [1, 1.07, 1.02],
                          boxShadow: [
                            "inset 0 1px 0 rgba(255,255,255,0.06)",
                            "0 0 0 2.5px rgba(167,139,250,0.42), 0 0 24px -4px rgba(139,92,246,0.55)",
                            "0 0 0 1.5px rgba(167,139,250,0.22), 0 0 14px -6px rgba(139,92,246,0.3)",
                          ],
                        }
                      : {
                          scale: isSender ? 1.08 : isReceiver ? 1.05 : 1,
                          boxShadow: isSender
                            ? "0 0 0 3px rgba(129,140,248,0.34), 0 0 34px -4px rgba(99,102,241,0.72)"
                            : isReceiver
                              ? "0 0 0 2.5px rgba(52,211,153,0.28), 0 0 24px -4px rgba(16,185,129,0.45)"
                              : "inset 0 1px 0 rgba(255,255,255,0.06)",
                        }
                  }
                  transition={
                    isVia
                      ? { duration: 0.55, delay: viaPulseDelay, ease: "easeOut" }
                      : { type: "spring", stiffness: 340, damping: 24 }
                  }
                  className={`relative z-10 flex h-16 items-center justify-center rounded-2xl border bg-[#0b0d15] transition-colors duration-200 ${
                    Icon
                      ? "w-16"
                      : "min-w-16 whitespace-nowrap px-3.5 font-mono text-base font-semibold tracking-tight"
                  } ${borderAndText}`}
                >
                  {/* Opaque-backed inner tint layer so z-0 track never shows through translucent tints */}
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute inset-0 rounded-[15px] transition-colors duration-200 ${innerTint}`}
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
                      className={`absolute -right-2 -top-2 z-20 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none shadow-sm transition-colors duration-200 ${cornerTone}`}
                    >
                      {badge}
                    </span>
                  )}
                </motion.div>

                {/* Fixed-height Sender / VIA / Receiver indicator slot */}
                <div className="flex h-5 items-center justify-center">
                  {isSender && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-indigo-400/40 bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-300" />
                      {phase === "local" ? "Active" : "Sender"}
                    </span>
                  )}
                  {isVia && (
                    <motion.span
                      key={`via-tag-${node.id}-${safeIdx}`}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: viaPulseDelay, duration: 0.25 }}
                      className="inline-flex items-center rounded-full border border-violet-400/25 bg-violet-500/[0.1] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-violet-300/85"
                    >
                      VIA
                    </motion.span>
                  )}
                  {isReceiver && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
                      Receiver
                    </span>
                  )}
                </div>

                <span
                  className={`study-node-label text-center font-semibold transition-colors ${
                    isSender
                      ? "text-white"
                      : isReceiver
                        ? "text-emerald-100"
                        : isVia
                          ? "text-violet-100/90"
                          : "text-zinc-200 group-hover:text-white"
                  }`}
                >
                  {cleanMathText(node.label)}
                </span>
                <span className="study-node-sublabel text-center text-zinc-400">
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
                className={`study-badge inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1 font-mono font-semibold text-white shadow-[0_6px_22px_-2px_rgba(99,102,241,0.65)] ${
                  isTransit
                    ? "border-emerald-300/45 bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500/90"
                    : "border-indigo-300/50 bg-gradient-to-r from-indigo-500 to-violet-500"
                }`}
              >
                {isTransit && !goingRight && (
                  <ArrowLeft size={14} strokeWidth={2.5} className="shrink-0 text-white" />
                )}
                <span>{cleanMathText(step.packetLabel)}</span>
                {isTransit && goingRight && (
                  <ArrowRight size={14} strokeWidth={2.5} className="shrink-0 text-white" />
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
          className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0b12]/80 p-5 pl-6 lg:p-6 lg:pl-7"
        >
          <span
            aria-hidden
            className={`absolute bottom-0 left-0 top-0 w-1 transition-colors duration-300 ${
              isTransit
                ? "bg-gradient-to-b from-indigo-400 via-violet-400 to-emerald-400"
                : "bg-gradient-to-b from-indigo-400 to-violet-500"
            }`}
          />

          <div className="mb-2 flex flex-wrap items-center gap-2.5">
            <span className="study-badge font-mono font-semibold uppercase tracking-wider text-indigo-300">
              Step {safeIdx + 1} / {totalFrames}
            </span>

            {isReady && (
              <span className="study-badge inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/12 px-3 py-0.5 font-medium text-indigo-200">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-300" />
                เตรียมที่ {fromLabel}
              </span>
            )}

            {isTransit && (
              <span
                className={`study-badge inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-medium transition-colors duration-300 ${
                  hasArrived
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-100"
                    : "border-indigo-400/35 bg-indigo-500/15 text-indigo-100"
                }`}
              >
                {hasArrived ? (
                  <Check size={13} strokeWidth={2.75} className="shrink-0 text-emerald-300" />
                ) : (
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-300" />
                )}
                {hasArrived ? "ส่งถึง:" : "กำลังส่ง:"} {fromLabel} → {toLabel}
              </span>
            )}

            {phase === "local" && (
              <span className="study-badge inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/12 px-3 py-0.5 font-medium text-indigo-200">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-300" />
                {fromLabel}
              </span>
            )}
          </div>

          <h4 className="study-heading font-semibold text-white">{cleanMathText(step.title)}</h4>
          <p className="study-prose mt-2 text-zinc-200">
            <InlineRich text={step.description} />
          </p>
        </motion.div>
      </AnimatePresence>

      {/* Tactile Playback Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/25 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {frames.map((f, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Go to step ${i + 1}`}
              onClick={() => jumpToFrame(i)}
              className={`h-2 rounded-full transition-all duration-200 ${
                i === safeIdx
                  ? f.phase === "transit"
                    ? "w-7 bg-gradient-to-r from-indigo-400 to-emerald-400"
                    : "w-7 bg-gradient-to-r from-indigo-400 to-violet-400"
                  : i < safeIdx
                    ? "w-2 bg-indigo-400/45 hover:bg-indigo-300/70"
                    : "w-2 bg-white/15 hover:bg-white/35"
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_16px_-4px_rgba(99,102,241,0.6)] transition hover:brightness-110 active:scale-[0.98]"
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
      className="flex items-center gap-1 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-sm text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.1] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-white/[0.1] disabled:hover:bg-white/[0.04]"
    >
      {children}
    </button>
  );
}
