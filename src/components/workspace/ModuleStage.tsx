"use client";

import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, ListChecks, Loader2 } from "lucide-react";
import type { LessonModule } from "@/types/lesson";
import { VisualRenderer } from "@/components/visuals/registry";
import { cleanMathText } from "@/components/ui/RichText";
import { CommonPitfallsCard, CoreCard, ExtraCard, WorkedExampleCard } from "./ContentCards";
import { SideQuestDrawer } from "./SideQuestDrawer";

export function ModuleStage({
  module,
  index,
  total,
  hasQuiz,
  isUpdating,
  onPrev,
  onComplete,
}: {
  module: LessonModule;
  index: number;
  total: number;
  hasQuiz: boolean;
  isUpdating?: boolean;
  onPrev: () => void;
  onComplete: () => void;
}) {
  const last = index === total - 1;
  return (
    <motion.div
      key={module.id}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="w-full space-y-6"
    >
      <div>
        <div className="study-badge font-medium uppercase tracking-wide text-indigo-300">
          Module {index + 1} of {total}
          {isUpdating ? "+" : ""}
        </div>
        <h1 className="study-title mt-1.5 font-bold tracking-tight text-white">
          {cleanMathText(module.title)}
        </h1>
      </div>

      <VisualRenderer spec={module.visual} />

      <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
        <CoreCard module={module} />
        <ExtraCard module={module} />
      </div>

      {module.workedExample && <WorkedExampleCard example={module.workedExample} />}

      {module.commonPitfalls && module.commonPitfalls.length > 0 && (
        <CommonPitfallsCard pitfalls={module.commonPitfalls} />
      )}

      {module.sideQuest && <SideQuestDrawer sideQuest={module.sideQuest} />}

      <div className="flex w-full items-center justify-between border-t border-white/10 pt-6">
        <button
          onClick={onPrev}
          disabled={index === 0}
          className="flex items-center gap-2 rounded-lg border border-white/10 px-5 py-3 text-base text-zinc-300 transition hover:bg-white/[0.06] disabled:opacity-30"
        >
          <ArrowLeft size={16} /> Previous
        </button>
        <button
          onClick={onComplete}
          className="flex items-center gap-2 rounded-lg bg-indigo-500 px-6 py-3 text-base font-semibold text-white transition hover:bg-indigo-400"
        >
          {last ? (
            isUpdating ? (
              <><Loader2 size={16} className="animate-spin" /> Mark complete (loading more…)</>
            ) : hasQuiz ? (
              <><ListChecks size={16} /> Complete &amp; start quiz</>
            ) : (
              <><Check size={16} /> Complete lesson</>
            )
          ) : (
            <>Complete &amp; next <ArrowRight size={16} /></>
          )}
        </button>
      </div>
    </motion.div>
  );
}
