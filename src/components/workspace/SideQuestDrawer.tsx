"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, LifeBuoy } from "lucide-react";
import type { LessonModule } from "@/types/lesson";
import { cleanMathText, InlineRich, RichText } from "@/components/ui/RichText";

export function SideQuestDrawer({ sideQuest }: { sideQuest: NonNullable<LessonModule["sideQuest"]> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-violet-400/25 bg-violet-500/[0.06]">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-6 py-4.5 text-left" aria-expanded={open}>
        <LifeBuoy size={22} className="shrink-0 text-violet-300" />
        <span className="study-prose flex-1 font-medium text-violet-100">
          {cleanMathText(sideQuest.triggerLabel || "ยังไม่เก็ต? ปูพื้นฐานตรงนี้")}
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="text-violet-300">
          <ChevronDown size={18} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="space-y-4 border-t border-violet-400/15 px-6 pb-6 pt-5">
              {sideQuest.title && (
                <h4 className="study-heading font-semibold text-white">{cleanMathText(sideQuest.title)}</h4>
              )}
              <RichText text={sideQuest.explanation} />
              {sideQuest.takeaway && (
                <div className="study-prose rounded-xl bg-violet-500/15 px-4 py-3.5 text-violet-100">
                  <span className="font-semibold">สรุป: </span>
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
