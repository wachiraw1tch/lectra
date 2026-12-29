"use client";

import { useId, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Crown, Equal, Focus, Table2 } from "lucide-react";
import type { Accent, CompareMatrixVisualSpec } from "@/types/lesson";
import { cleanMathText, InlineRich } from "@/components/ui/RichText";

interface AccentTokens {
  bg: string;
  border: string;
  bar: string;
  text: string;
  ring: string;
  pillBg: string;
  pillText: string;
}

const ACCENTS: Record<Accent, AccentTokens> = {
  indigo: {
    bg: "var(--cmp-indigo-bg)",
    border: "var(--cmp-indigo-border)",
    bar: "var(--cmp-indigo-bar)",
    text: "var(--cmp-indigo-text)",
    ring: "var(--cmp-indigo-ring)",
    pillBg: "var(--cmp-indigo-pill-bg)",
    pillText: "var(--cmp-indigo-pill-text)",
  },
  cyan: {
    bg: "var(--cmp-cyan-bg)",
    border: "var(--cmp-cyan-border)",
    bar: "var(--cmp-cyan-bar)",
    text: "var(--cmp-cyan-text)",
    ring: "var(--cmp-cyan-ring)",
    pillBg: "var(--cmp-cyan-pill-bg)",
    pillText: "var(--cmp-cyan-pill-text)",
  },
  emerald: {
    bg: "var(--cmp-emerald-bg)",
    border: "var(--cmp-emerald-border)",
    bar: "var(--cmp-emerald-bar)",
    text: "var(--cmp-emerald-text)",
    ring: "var(--cmp-emerald-ring)",
    pillBg: "var(--cmp-emerald-pill-bg)",
    pillText: "var(--cmp-emerald-pill-text)",
  },
  amber: {
    bg: "var(--cmp-amber-bg)",
    border: "var(--cmp-amber-border)",
    bar: "var(--cmp-amber-bar)",
    text: "var(--cmp-amber-text)",
    ring: "var(--cmp-amber-ring)",
    pillBg: "var(--cmp-amber-pill-bg)",
    pillText: "var(--cmp-amber-pill-text)",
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
      {/* Side-by-side soft editorial tinted subject header panels */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[
          { item: spec.leftItem, a: L },
          { item: spec.rightItem, a: R },
        ].map(({ item, a }) => (
          <div
            key={item.name}
            style={{
              borderColor: a.border,
              backgroundColor: a.bg,
            }}
            className="relative overflow-hidden rounded-2xl border p-5"
          >
            <div
              aria-hidden
              style={{ background: a.bar }}
              className="absolute inset-x-0 top-0 h-[3px]"
            />
            <div className="study-heading font-semibold" style={{ color: a.text }}>
              {cleanMathText(item.name)}
            </div>
            <div className="study-node-sublabel mt-1 text-[var(--text-secondary)]">
              {cleanMathText(item.tagline)}
            </div>
          </div>
        ))}
      </div>

      {/* Interactive dimension tabs + Focus / Table view toggle */}
      <div className="lectra-no-print flex flex-wrap items-center justify-between gap-3 print:hidden">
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
                style={
                  isSelected
                    ? { borderColor: "var(--accent-border-strong)", color: "var(--accent-ink)" }
                    : undefined
                }
                className={`study-badge relative rounded-full border px-4 py-1.5 font-medium transition ${
                  isSelected
                    ? ""
                    : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId={`compare-tab-${uid}`}
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    style={{ backgroundColor: "var(--accent-soft)" }}
                    className="absolute inset-0 rounded-full"
                  />
                )}
                <span className="relative z-10">{cleanMathText(d.label)}</span>
              </button>
            );
          })}
        </div>

        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-segmented-track)] p-1">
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
                    ? "bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-[var(--shadow-control)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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

            <div
              className="study-prose relative flex items-start gap-3 overflow-hidden rounded-2xl border py-4 pl-5 pr-5 text-[var(--text-primary)]"
              style={{
                borderColor: "var(--warning-border)",
                backgroundColor: "var(--warning-soft)",
              }}
            >
              <span
                aria-hidden
                className="absolute bottom-0 left-0 top-0 w-1"
                style={{ background: "var(--warning-bar)" }}
              />
              {active.winner === "tie" ? (
                <Equal size={20} className="mt-1.5 shrink-0" style={{ color: "var(--warning)" }} />
              ) : (
                <Crown size={20} className="mt-1.5 shrink-0" style={{ color: "var(--warning)" }} />
              )}
              <span>
                <span className="font-semibold" style={{ color: "var(--warning-ink)" }}>
                  Trade-off:{" "}
                </span>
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
            className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
          >
            <div className="grid grid-cols-[160px_1fr_1fr] gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <span>Dimension</span>
              <span style={{ color: L.text }}>{cleanMathText(spec.leftItem.name)}</span>
              <span style={{ color: R.text }}>{cleanMathText(spec.rightItem.name)}</span>
            </div>
            {spec.dimensions.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setActiveId(d.id);
                  setView("focus");
                }}
                className="study-prose grid w-full grid-cols-[160px_1fr_1fr] gap-4 border-b border-[var(--border-divider)] px-5 py-4 text-left transition last:border-0 hover:bg-[var(--bg-card-subtle)]"
              >
                <span className="font-semibold text-[var(--text-primary)]">
                  {cleanMathText(d.label)}
                </span>
                <span
                  className={d.winner === "left" ? "font-semibold" : "text-[var(--text-secondary)]"}
                  style={d.winner === "left" ? { color: "var(--success-ink)" } : undefined}
                >
                  <InlineRich text={d.leftValue} />
                </span>
                <span
                  className={d.winner === "right" ? "font-semibold" : "text-[var(--text-secondary)]"}
                  style={d.winner === "right" ? { color: "var(--success-ink)" } : undefined}
                >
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
  a: AccentTokens;
  win: boolean;
}) {
  return (
    <div
      style={{
        backgroundColor: win ? a.bg : "var(--bg-card)",
        borderColor: win ? a.border : "var(--border-subtle)",
        boxShadow: win ? `0 0 0 2px ${a.ring}` : "var(--shadow-card)",
      }}
      className="relative rounded-2xl border p-5 transition"
    >
      {win && (
        <span
          style={{
            backgroundColor: a.pillBg,
            color: a.pillText,
          }}
          className="absolute -top-3 right-4 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm"
        >
          <Crown size={11} /> Better here
        </span>
      )}
      <div className="study-badge mb-2 font-semibold uppercase tracking-wider" style={{ color: a.text }}>
        {cleanMathText(name)}
      </div>
      <div className="study-prose text-[var(--text-primary)]">
        <InlineRich text={value} />
      </div>
    </div>
  );
}
