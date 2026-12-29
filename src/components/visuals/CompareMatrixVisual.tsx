"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight, Crown, Equal } from "lucide-react";
import type { Accent, CompareMatrixVisualSpec } from "@/types/lesson";
import { InlineRich } from "@/components/ui/RichText";

const ACCENTS: Record<Accent, { ring: string; bg: string; text: string; solid: string }> = {
  indigo: { ring: "ring-indigo-400/60", bg: "bg-indigo-500/10", text: "text-indigo-200", solid: "bg-indigo-500" },
  cyan: { ring: "ring-cyan-400/60", bg: "bg-cyan-500/10", text: "text-cyan-200", solid: "bg-cyan-500" },
  emerald: { ring: "ring-emerald-400/60", bg: "bg-emerald-500/10", text: "text-emerald-200", solid: "bg-emerald-500" },
  amber: { ring: "ring-amber-400/60", bg: "bg-amber-500/10", text: "text-amber-200", solid: "bg-amber-500" },
};

type View = "focus" | "all";

export function CompareMatrixVisual({ spec }: { spec: CompareMatrixVisualSpec }) {
  const [view, setView] = useState<View>("focus");
  const [activeId, setActiveId] = useState(spec.dimensions[0].id);
  const L = ACCENTS[spec.leftItem.accent];
  const R = ACCENTS[spec.rightItem.accent];
  const active = spec.dimensions.find((d) => d.id === activeId) ?? spec.dimensions[0];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        {[{ item: spec.leftItem, a: L }, { item: spec.rightItem, a: R }].map(({ item, a }) => (
          <div key={item.name} className={`rounded-xl border border-white/10 ${a.bg} p-5`}>
            <div className={`study-heading font-semibold ${a.text}`}>{item.name}</div>
            <div className="study-node-sublabel mt-1 text-zinc-400">{item.tagline}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {spec.dimensions.map((d) => (
            <button
              key={d.id}
              onClick={() => { setActiveId(d.id); setView("focus"); }}
              className={`study-badge rounded-full border px-4 py-1.5 font-medium transition ${
                view === "focus" && d.id === active.id
                  ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-100"
                  : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setView((v) => (v === "focus" ? "all" : "focus"))}
          className="study-badge flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-2 text-zinc-300 hover:bg-white/10"
        >
          <ArrowLeftRight size={15} />
          {view === "focus" ? "Show all" : "Focus view"}
        </button>
      </div>

      <AnimatePresence mode="wait">
        {view === "focus" ? (
          <motion.div
            key={`f-${active.id}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-4">
              <ValueCard name={spec.leftItem.name} value={active.leftValue} a={L} win={active.winner === "left"} />
              <ValueCard name={spec.rightItem.name} value={active.rightValue} a={R} win={active.winner === "right"} />
            </div>
            <div className="study-prose flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-4 text-amber-100/95">
              {active.winner === "tie" ? <Equal size={20} className="mt-1.5 shrink-0" /> : <Crown size={20} className="mt-1.5 shrink-0" />}
              <span><span className="font-semibold">Trade-off: </span><InlineRich text={active.tradeoffNote} /></span>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="all"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="overflow-hidden rounded-xl border border-white/10"
          >
            {spec.dimensions.map((d) => (
              <button
                key={d.id}
                onClick={() => { setActiveId(d.id); setView("focus"); }}
                className="study-prose grid w-full grid-cols-[160px_1fr_1fr] gap-4 border-b border-white/5 px-4 py-3.5 text-left last:border-0 hover:bg-white/[0.04]"
              >
                <span className="font-semibold text-zinc-200">{d.label}</span>
                <span className={d.winner === "left" ? "text-emerald-300" : "text-zinc-300"}>{d.leftValue}</span>
                <span className={d.winner === "right" ? "text-emerald-300" : "text-zinc-300"}>{d.rightValue}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ValueCard({ name, value, a, win }: { name: string; value: string; a: (typeof ACCENTS)[Accent]; win: boolean }) {
  return (
    <div className={`relative rounded-xl border border-white/10 bg-white/[0.03] p-5 ${win ? `ring-2 ${a.ring}` : ""}`}>
      {win && (
        <span className={`absolute -top-2.5 right-3 flex items-center gap-1 rounded-full ${a.solid} px-2.5 py-0.5 text-[11px] font-semibold text-white`}>
          <Crown size={11} /> Better here
        </span>
      )}
      <div className={`study-badge mb-2 font-semibold uppercase tracking-wide ${a.text}`}>{name}</div>
      <div className="study-prose text-zinc-100"><InlineRich text={value} /></div>
    </div>
  );
}
