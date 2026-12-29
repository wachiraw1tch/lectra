"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, LifeBuoy } from "lucide-react";
import type { LessonModule } from "@/types/lesson";
import { cleanMathText, InlineRich, RichText } from "@/components/ui/RichText";

export function SideQuestDrawer({
  sideQuest,
}: {
  sideQuest: NonNullable<LessonModule["sideQuest"]>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="lectra-card lectra-print-avoid relative w-full overflow-hidden rounded-2xl border transition"
      style={{ borderColor: open ? "var(--plum-border)" : "var(--border-card)" }}
    >
      <span
        aria-hidden
        className="absolute bottom-0 left-0 top-0 w-1"
        style={{ background: "var(--plum-bar)" }}
      />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="group flex w-full items-center gap-4 py-5 pl-6 pr-6 text-left outline-none transition-colors hover:bg-[var(--plum-soft)]"
        aria-expanded={open}
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
          style={{
            borderColor: "var(--plum-border)",
            backgroundColor: "var(--plum-soft)",
            color: "var(--plum)",
          }}
        >
          <LifeBuoy size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className="block text-xs font-semibold uppercase tracking-[0.12em]"
            style={{ color: "var(--plum-ink)" }}
          >
            Prerequisite Side-Quest
          </span>
          <span className="study-prose mt-0.5 block font-medium text-[var(--text-primary)]">
            {cleanMathText(sideQuest.triggerLabel || "ยังไม่เก็ต? ปูพื้นฐานตรงนี้")}
          </span>
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 360, damping: 28 }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors"
          style={{
            borderColor: "var(--plum-border)",
            backgroundColor: "var(--plum-soft)",
            color: "var(--plum-ink)",
          }}
        >
          <ChevronDown size={18} />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="space-y-4 border-t border-[var(--border-divider)] bg-[var(--bg-card-subtle)] px-6 pb-6 pt-5 lg:px-8">
              {sideQuest.title && (
                <h4 className="study-heading font-semibold text-[var(--text-primary)]">
                  {cleanMathText(sideQuest.title)}
                </h4>
              )}
              <RichText text={sideQuest.explanation} />
              {sideQuest.takeaway && (
                <div
                  className="study-prose rounded-xl border px-4 py-3.5 text-[var(--text-primary)]"
                  style={{
                    borderColor: "var(--plum-border)",
                    backgroundColor: "var(--plum-soft)",
                  }}
                >
                  <span className="font-semibold" style={{ color: "var(--plum-ink)" }}>
                    สรุปสั้นๆ:{" "}
                  </span>
                  <InlineRich text={sideQuest.takeaway} />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
