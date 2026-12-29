"use client";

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
    <div className="space-y-4">
      <h3 className="study-heading font-semibold text-white">
        <InlineRich text={question.prompt} />
      </h3>
      <div className="space-y-2.5">
        {question.options.map((o) => {
          const isPicked = picked === o.id;
          const isCorrect = o.id === question.correctOptionId;
          const showFeedback = answered && (isPicked || isCorrect);
          let style = "border-white/10 hover:border-white/30 hover:bg-white/[0.04]";
          if (answered) {
            if (isCorrect) style = "border-emerald-400/50 bg-emerald-500/10";
            else if (isPicked) style = "border-red-400/50 bg-red-500/10";
            else style = "border-white/5 opacity-60";
          }
          return (
            <button
              key={o.id}
              disabled={answered}
              onClick={() => onAnswer({ answer: o.id, correct: isCorrect })}
              className={`w-full rounded-xl border p-4 text-left transition ${style}`}
            >
              <div className="flex items-start gap-3">
                <span className="mt-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/20 text-xs text-zinc-400">
                  {answered && isCorrect ? <Check size={14} className="text-emerald-300" /> : answered && isPicked ? <X size={14} className="text-red-300" /> : o.id.toUpperCase().slice(0, 1)}
                </span>
                <div className="study-prose text-zinc-100">
                  <InlineRich text={o.text} />
                  {showFeedback && o.explanation && (
                    <p className={`mt-2 ${isCorrect ? "text-emerald-200/95" : "text-red-200/95"}`}>
                      <InlineRich text={o.explanation} />
                    </p>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
