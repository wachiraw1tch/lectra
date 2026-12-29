"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, X } from "lucide-react";
import type { MultipleChoiceQuestion, QuizAnswerState } from "@/types/lesson";
import { InlineRich } from "@/components/ui/RichText";

export function MultipleChoiceCard({
  question,
  saved,
  onAnswer,
}: {
  question: MultipleChoiceQuestion;
  saved?: QuizAnswerState;
  onAnswer: (a: QuizAnswerState) => void;
}) {
  const picked = saved?.answer as string | undefined;
  const answered = picked !== undefined;

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-300/80">
          Multiple Choice
        </span>
        <h3 className="study-heading font-semibold text-white">
          <InlineRich text={question.prompt} />
        </h3>
      </div>

      <div className="space-y-3">
        {question.options.map((o, idx) => {
          const isPicked = picked === o.id;
          const isCorrect = o.id === question.correctOptionId;
          const showFeedback = answered && (isPicked || isCorrect);
          const letter = String.fromCharCode(65 + idx);

          let cardStyle =
            "border-white/[0.09] bg-[#0a0b12]/70 hover:border-indigo-400/45 hover:bg-indigo-500/[0.07]";
          let badgeStyle = "border-white/15 bg-white/[0.05] text-zinc-300";

          if (answered) {
            if (isCorrect) {
              cardStyle =
                "border-emerald-400/55 bg-emerald-500/[0.11] shadow-[0_0_24px_-8px_rgba(16,185,129,0.45)]";
              badgeStyle = "border-emerald-400/60 bg-emerald-500/25 text-emerald-200";
            } else if (isPicked) {
              cardStyle = "border-rose-400/55 bg-rose-500/[0.11]";
              badgeStyle = "border-rose-400/60 bg-rose-500/25 text-rose-200";
            } else {
              cardStyle = "border-white/[0.05] bg-[#0a0b12]/40 opacity-50";
              badgeStyle = "border-white/10 bg-white/[0.03] text-zinc-500";
            }
          }

          return (
            <button
              key={o.id}
              type="button"
              disabled={answered}
              onClick={() => onAnswer({ answer: o.id, correct: isCorrect })}
              className={`group w-full rounded-2xl border p-4 text-left transition duration-200 sm:p-5 ${cardStyle}`}
            >
              <div className="flex items-start gap-3.5">
                <span
                  className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold transition ${badgeStyle}`}
                >
                  {answered && isCorrect ? (
                    <Check size={15} strokeWidth={2.5} />
                  ) : answered && isPicked ? (
                    <X size={15} strokeWidth={2.5} />
                  ) : (
                    letter
                  )}
                </span>

                <div className="study-prose min-w-0 flex-1 text-zinc-100">
                  <InlineRich text={o.text} />

                  <AnimatePresence initial={false}>
                    {showFeedback && o.explanation && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <p
                          className={`mt-3 rounded-xl border px-4 py-3 ${
                            isCorrect
                              ? "border-emerald-400/25 bg-emerald-500/[0.08] text-emerald-100"
                              : "border-rose-400/25 bg-rose-500/[0.08] text-rose-100"
                          }`}
                        >
                          <InlineRich text={o.explanation} />
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
