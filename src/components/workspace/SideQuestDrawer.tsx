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
    <div className="lectra-card w-full overflow-hidden rounded-2xl border border-violet-400/25 transition hover:border-violet-400/40">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-4 px-6 py-5 text-left outline-none transition-colors hover:bg-violet-500/[0.06] focus-visible:bg-violet-500/[0.09]"
        aria-expanded={open}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/15 text-violet-300">
          <LifeBuoy size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-violet-300/80">
            Prerequisite Side-Quest
          </span>
          <span className="study-prose mt-0.5 block font-medium text-violet-100">
            {cleanMathText(sideQuest.triggerLabel || "ยังไม่เก็ต? ปูพื้นฐานตรงนี้")}
          </span>
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 360, damping: 28 }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-500/[0.12] text-violet-200 transition-colors group-hover:bg-violet-500/20"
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
            <div className="space-y-4 border-t border-violet-400/15 bg-violet-500/[0.04] px-6 pb-6 pt-5 lg:px-7">
              {sideQuest.title && (
                <h4 className="study-heading font-semibold text-white">
                  {cleanMathText(sideQuest.title)}
                </h4>
              )}
              <RichText text={sideQuest.explanation} />
              {sideQuest.takeaway && (
                <div className="study-prose rounded-xl border border-violet-400/25 bg-violet-500/[0.12] px-4 py-3.5 text-violet-100">
                  <span className="font-semibold text-violet-200">สรุปสั้นๆ: </span>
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
