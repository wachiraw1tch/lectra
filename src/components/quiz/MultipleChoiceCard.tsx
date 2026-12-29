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
        <span
          className="text-xs font-semibold uppercase tracking-[0.14em]"
          style={{ color: "var(--accent-ink)" }}
        >
          Multiple Choice
        </span>
        <h3 className="study-heading font-semibold text-[var(--text-primary)]">
          <InlineRich text={question.prompt} />
        </h3>
      </div>

      <div className="space-y-3">
        {question.options.map((o, idx) => {
          const isPicked = picked === o.id;
          const isCorrect = o.id === question.correctOptionId;
          const showFeedback = answered && (isPicked || isCorrect);
          const letter = String.fromCharCode(65 + idx);

          const cardStyle: React.CSSProperties = answered
            ? isCorrect
              ? {
                  borderColor: "var(--success-border)",
                  backgroundColor: "var(--success-soft)",
                }
              : isPicked
                ? {
                    borderColor: "var(--danger-border)",
                    backgroundColor: "var(--danger-soft)",
                  }
                : {
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-card-subtle)",
                    opacity: 0.52,
                  }
            : {
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-card-subtle)",
              };

          const badgeStyle: React.CSSProperties = answered
            ? isCorrect
              ? {
                  borderColor: "var(--success)",
                  backgroundColor: "var(--success)",
                  color: "var(--text-on-accent)",
                }
              : isPicked
                ? {
                    borderColor: "var(--danger)",
                    backgroundColor: "var(--danger)",
                    color: "var(--text-on-accent)",
                  }
                : {
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-muted)",
                  }
            : {
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--bg-card)",
                color: "var(--text-secondary)",
              };

          return (
            <button
              key={o.id}
              type="button"
              disabled={answered}
              onClick={() => onAnswer({ answer: o.id, correct: isCorrect })}
              style={cardStyle}
              className={`group w-full rounded-2xl border p-4 text-left transition duration-200 sm:p-5 ${
                answered
                  ? ""
                  : "hover:border-[var(--accent-border-strong)] hover:bg-[var(--accent-soft)]"
              }`}
            >
              <div className="flex items-start gap-3.5">
                <span
                  style={badgeStyle}
                  className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold transition"
                >
                  {answered && isCorrect ? (
                    <Check size={15} strokeWidth={2.5} />
                  ) : answered && isPicked ? (
                    <X size={15} strokeWidth={2.5} />
                  ) : (
                    letter
                  )}
                </span>

                <div className="study-prose min-w-0 flex-1 text-[var(--text-primary)]">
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
                          style={{
                            borderColor: isCorrect
                              ? "var(--success-border)"
                              : "var(--danger-border)",
                            backgroundColor: "var(--bg-card)",
                            color: "var(--text-primary)",
                          }}
                          className="mt-3 rounded-xl border px-4 py-3"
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
