"use client";

import { useId, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Crown, Equal, Focus, Table2 } from "lucide-react";
import type { Accent, CompareMatrixVisualSpec } from "@/types/lesson";
import { cleanMathText, InlineRich } from "@/components/ui/RichText";

const ACCENTS: Record<
  Accent,
  { ring: string; bg: string; bar: string; text: string; pill: string; border: string }
> = {
  indigo: {
    ring: "ring-indigo-400/50",
    bg: "bg-indigo-500/[0.09]",
    bar: "from-indigo-400/80 to-indigo-400/15",
    text: "text-indigo-200",
    pill: "border-indigo-300/40 bg-indigo-500 text-white",
    border: "border-indigo-400/25",
  },
  cyan: {
    ring: "ring-sky-400/50",
    bg: "bg-sky-500/[0.09]",
    bar: "from-sky-400/80 to-sky-400/15",
    text: "text-sky-200",
    pill: "border-sky-300/40 bg-sky-500 text-zinc-950",
    border: "border-sky-400/25",
  },
  emerald: {
    ring: "ring-emerald-400/50",
    bg: "bg-emerald-500/[0.09]",
    bar: "from-emerald-400/80 to-emerald-400/15",
    text: "text-emerald-200",
    pill: "border-emerald-300/40 bg-emerald-500 text-zinc-950",
    border: "border-emerald-400/25",
  },
  amber: {
    ring: "ring-amber-400/50",
    bg: "bg-amber-500/[0.09]",
    bar: "from-amber-400/80 to-amber-400/15",
    text: "text-amber-200",
    pill: "border-amber-300/40 bg-amber-500 text-zinc-950",
    border: "border-amber-400/25",
  },
};

type View = "focus" | "all";

export function CompareMatrixVisual({ spec }: { spec: CompareMatrixVisualSpec }) {
  const uid = useId();
  const [view, setView] = useState<View>("focus");
  const [activeId, setActiveId] = useState(spec.dimensions[0].id);
  const L = ACCENTS[spec.leftItem.accent];
  const R = ACCENTS[spec.rightItem.accent];
  const active = spec.dimensions.find((d) => d.id === activeId) ?? spec.dimensions[0];

  return (
    <div className="space-y-5">
      {/* Side-by-side subject header cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[
          { item: spec.leftItem, a: L },
          { item: spec.rightItem, a: R },
        ].map(({ item, a }) => (
          <div
            key={item.name}
            className={`relative overflow-hidden rounded-2xl border ${a.border} ${a.bg} p-5`}
          >
            <div
              aria-hidden
              className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${a.bar}`}
            />
            <div className={`study-heading font-semibold ${a.text}`}>
              {cleanMathText(item.name)}
            </div>
            <div className="study-node-sublabel mt-1 text-zinc-400">
              {cleanMathText(item.tagline)}
            </div>
          </div>
        ))}
      </div>

      {/* Interactive dimension tabs + Focus / Table view toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {spec.dimensions.map((d) => {
            const isSelected = view === "focus" && d.id === active.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setActiveId(d.id);
                  setView("focus");
                }}
                className={`study-badge relative rounded-full border px-4 py-1.5 font-medium transition ${
                  isSelected
                    ? "border-indigo-400/50 text-white"
                    : "border-white/[0.09] bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId={`compare-tab-${uid}`}
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-indigo-500/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                  />
                )}
                <span className="relative z-10">{cleanMathText(d.label)}</span>
              </button>
            );
          })}
        </div>

        <div className="inline-flex rounded-xl border border-white/[0.08] bg-black/40 p-1">
          {(
            [
              ["focus", "Focus", Focus],
              ["all", "All rows", Table2],
            ] as const
          ).map(([v, label, Icon]) => {
            const on = view === v;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  on
                    ? "bg-white/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon size={13} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {view === "focus" ? (
          <motion.div
            key={`f-${active.id}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ValueCard
                name={spec.leftItem.name}
                value={active.leftValue}
                a={L}
                win={active.winner === "left"}
              />
              <ValueCard
                name={spec.rightItem.name}
                value={active.rightValue}
                a={R}
                win={active.winner === "right"}
              />
            </div>

            <div className="study-prose relative flex items-start gap-3 overflow-hidden rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] py-4 pl-5 pr-5 text-amber-100/95">
              <span aria-hidden className="absolute bottom-0 left-0 top-0 w-1 bg-amber-400/80" />
              {active.winner === "tie" ? (
                <Equal size={20} className="mt-1.5 shrink-0 text-amber-300" />
              ) : (
                <Crown size={20} className="mt-1.5 shrink-0 text-amber-300" />
              )}
              <span>
                <span className="font-semibold text-amber-200">Trade-off: </span>
                <InlineRich text={active.tradeoffNote} />
              </span>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="all"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0b11]/80"
          >
            <div className="grid grid-cols-[160px_1fr_1fr] gap-4 border-b border-white/[0.08] bg-white/[0.03] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <span>Dimension</span>
              <span className={L.text}>{cleanMathText(spec.leftItem.name)}</span>
              <span className={R.text}>{cleanMathText(spec.rightItem.name)}</span>
            </div>
            {spec.dimensions.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setActiveId(d.id);
                  setView("focus");
                }}
                className="study-prose grid w-full grid-cols-[160px_1fr_1fr] gap-4 border-b border-white/[0.05] px-5 py-4 text-left transition last:border-0 hover:bg-white/[0.04]"
              >
                <span className="font-semibold text-zinc-200">{cleanMathText(d.label)}</span>
                <span className={d.winner === "left" ? "text-emerald-300" : "text-zinc-300"}>
                  <InlineRich text={d.leftValue} />
                </span>
                <span className={d.winner === "right" ? "text-emerald-300" : "text-zinc-300"}>
                  <InlineRich text={d.rightValue} />
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ValueCard({
  name,
  value,
  a,
  win,
}: {
  name: string;
  value: string;
  a: (typeof ACCENTS)[Accent];
  win: boolean;
}) {
  return (
    <div
      className={`relative rounded-2xl border bg-[#0a0b12]/80 p-5 transition ${
        win ? `border-transparent ring-2 ${a.ring}` : "border-white/[0.08]"
      }`}
    >
      {win && (
        <span
          className={`absolute -top-3 right-4 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-md ${a.pill}`}
        >
          <Crown size={11} /> Better here
        </span>
      )}
      <div className={`study-badge mb-2 font-semibold uppercase tracking-wider ${a.text}`}>
        {cleanMathText(name)}
      </div>
      <div className="study-prose text-zinc-100">
        <InlineRich text={value} />
      </div>
    </div>
  );
}
