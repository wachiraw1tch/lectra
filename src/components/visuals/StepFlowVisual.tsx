"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, type LucideIcon } from "lucide-react";
import type { StepFlowVisualSpec } from "@/types/lesson";
import { cleanMathText, InlineRich } from "@/components/ui/RichText";
import { resolveNodeIcon } from "@/lib/visuals/nodeIcons";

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

  if (/^[A-Za-z0-9/+-]{1,4}$/.test(clean)) {
    return clean.toUpperCase();
  }
  if (/\bI\/O\b/i.test(clean)) {
    return "I/O";
  }
  const numberedId = /\b([A-Za-z]{1,2})[_\s-]?(\d{1,2})\b/.exec(clean);
  if (numberedId) {
    return `${numberedId[1].toUpperCase()}${numberedId[2]}`;
  }
  const wordNum = /\b([A-Za-z])[A-Za-z]*\s+#?(\d{1,2})\b/.exec(clean);
  if (wordNum) {
    return `${wordNum[1].toUpperCase()}${wordNum[2]}`;
  }
  const acronym = /\b([A-Z]{2,4})\b/.exec(clean);
  if (acronym) {
    return acronym[1];
  }
  const latinWords = clean.match(/[A-Za-z]+/g);
  if (latinWords && latinWords.length > 0) {
    if (latinWords.length === 1) {
      return latinWords[0].slice(0, 4).toUpperCase();
    }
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

export function StepFlowVisual({ spec }: { spec: StepFlowVisualSpec }) {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const total = spec.steps.length;
  const step = spec.steps[idx];
  const n = spec.nodes.length;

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

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (idx >= total - 1) setPlaying(false);
      else setIdx((i) => i + 1);
    }, 2800);
    return () => clearTimeout(t);
  }, [playing, idx, total]);

  const pos = (id?: string) => {
    const i = spec.nodes.findIndex((x) => x.id === id);
    return `${((Math.max(i, 0) + 0.5) / n) * 100}%`;
  };
  const from = pos(step.activeNodeId);
  const to = step.targetNodeId ? pos(step.targetNodeId) : from;

  const togglePlay = () => {
    if (!playing && idx >= total - 1) setIdx(0);
    setPlaying((p) => !p);
  };

  return (
    <div className="space-y-5">
      <div className="relative w-full rounded-xl border border-white/10 bg-black/30 px-4 pb-6 pt-18">
        <div className="relative flex w-full items-start justify-evenly">
          {/* connector line aligned between first and last node centers (h-16 / 2 = top-8) */}
          <div
            className="absolute top-8 h-px bg-gradient-to-r from-white/15 via-white/25 to-white/15"
            style={{ left: `${50 / Math.max(n, 1)}%`, right: `${50 / Math.max(n, 1)}%` }}
          />
          {spec.nodes.map((node, nodeIdx) => {
            const isActive = node.id === step.activeNodeId;
            const isTarget = node.id === step.targetNodeId && !isActive;
            const isSource = isActive && Boolean(step.targetNodeId && step.targetNodeId !== node.id);
            const Icon = resolvedIcons[nodeIdx];
            const badge = badges[nodeIdx];
            const showCornerTag = Boolean(Icon && sharedIcons.has(Icon));

            const boxTone = isActive
              ? isSource
                ? "bg-indigo-500/25 text-indigo-200"
                : "bg-indigo-500/25 text-indigo-100"
              : isTarget
                ? "bg-emerald-500/20 text-emerald-200"
                : "bg-[#151722] text-zinc-400 group-hover:bg-[#1b1e2c] group-hover:text-zinc-200";

            const cornerTone = isActive
              ? "border-indigo-300/60 bg-indigo-500 text-white"
              : isTarget
                ? "border-emerald-300/60 bg-emerald-500 text-zinc-950"
                : "border-white/15 bg-[#1d2030] text-zinc-200";

            return (
              <button
                key={node.id}
                onClick={() => {
                  const i = spec.steps.findIndex((s) => s.activeNodeId === node.id);
                  if (i >= 0) {
                    setPlaying(false);
                    setIdx(i);
                  }
                }}
                className="group relative z-10 flex flex-1 flex-col items-center gap-2 px-1.5"
              >
                <motion.div
                  animate={{
                    scale: isActive || isTarget ? 1.08 : 1,
                    boxShadow: isActive
                      ? "0 0 0 2.5px rgba(129,140,248,0.65), 0 0 28px rgba(99,102,241,0.45)"
                      : isTarget
                        ? "0 0 0 2px rgba(52,211,153,0.6), 0 0 22px rgba(16,185,129,0.28)"
                        : "0 0 0 1px rgba(255,255,255,0.1)",
                  }}
                  transition={{ duration: 0.22 }}
                  className={`relative flex h-16 items-center justify-center rounded-2xl transition-colors duration-200 ${
                    Icon ? "w-16" : "min-w-16 whitespace-nowrap px-3.5 font-mono text-base font-semibold tracking-tight"
                  } ${boxTone}`}
                >
                  {Icon ? (
                    <Icon className="h-7 w-7 transition-colors duration-200" strokeWidth={1.75} />
                  ) : (
                    badge
                  )}
                  {showCornerTag && (
                    <span
                      className={`absolute -right-2 -top-2 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none shadow-sm transition-colors duration-200 ${cornerTone}`}
                    >
                      {badge}
                    </span>
                  )}
                </motion.div>
                <span
                  className={`study-node-label text-center font-semibold transition-colors ${
                    isActive
                      ? "text-white"
                      : isTarget
                        ? "text-emerald-100"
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
          {/* traveling packet */}
          <motion.div
            key={`${idx}-${step.activeNodeId}-${step.targetNodeId}`}
            initial={{ left: from, opacity: 0, scale: 0.6 }}
            animate={{ left: to, opacity: 1, scale: 1 }}
            transition={{ duration: 1.1, ease: "easeInOut" }}
            className="pointer-events-none absolute -top-12 z-20 -translate-x-1/2"
          >
            {step.packetLabel && (
              <div className="study-badge whitespace-nowrap rounded-full border border-indigo-300/40 bg-indigo-500 px-3.5 py-1 font-mono font-medium text-white shadow-lg shadow-indigo-500/30">
                {cleanMathText(step.packetLabel)}
              </div>
            )}
          </motion.div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={idx}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
          className="rounded-xl border border-white/10 bg-white/[0.03] p-5 lg:p-6"
        >
          <div className="study-badge mb-1.5 flex items-center gap-2 font-medium uppercase tracking-wide text-indigo-300">
            Step {idx + 1} / {total}
          </div>
          <h4 className="study-heading font-semibold text-white">{cleanMathText(step.title)}</h4>
          <p className="study-prose mt-2 text-zinc-200">
            <InlineRich text={step.description} />
          </p>
        </motion.div>
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {spec.steps.map((_, i) => (
            <button
              key={i}
              aria-label={`Go to step ${i + 1}`}
              onClick={() => {
                setPlaying(false);
                setIdx(i);
              }}
              className={`h-2 rounded-full transition-all ${
                i === idx ? "w-6 bg-indigo-400" : "w-2 bg-white/20 hover:bg-white/40"
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <CtrlBtn
            onClick={() => {
              setPlaying(false);
              setIdx(0);
            }}
            label="Reset"
          >
            <RotateCcw size={15} />
          </CtrlBtn>
          <CtrlBtn
            onClick={() => {
              setPlaying(false);
              setIdx((i) => Math.max(0, i - 1));
            }}
            disabled={idx === 0}
            label="Prev"
          >
            <ChevronLeft size={15} />
          </CtrlBtn>
          <button
            onClick={togglePlay}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-indigo-400"
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? "Pause" : "Play"}
          </button>
          <CtrlBtn
            onClick={() => {
              setPlaying(false);
              setIdx((i) => Math.min(total - 1, i + 1));
            }}
            disabled={idx === total - 1}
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
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-sm text-zinc-300 transition hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-white/[0.04]"
    >
      {children}
    </button>
  );
}
