"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Flag, RotateCcw, Target, Trophy } from "lucide-react";
import type { LessonPlan, QuizAnswerState } from "@/types/lesson";
import { MultipleChoiceCard } from "./MultipleChoiceCard";
import { SequenceOrderCard } from "./SequenceOrderCard";

export function QuizWorkspace({
  lesson,
  answers,
  finished,
  onAnswer,
  onFinish,
  onRetake,
  onReviewModule,
  onBackToModules,
}: {
  lesson: LessonPlan;
  answers: Record<string, QuizAnswerState>;
  finished: boolean;
  onAnswer: (questionId: string, a: QuizAnswerState) => void;
  onFinish: () => void;
  onRetake: () => void;
  onReviewModule: (moduleIndex: number) => void;
  onBackToModules: () => void;
}) {
  const qs = lesson.quizzes;
  const [cursor, setCursor] = useState(() => {
    const first = qs.findIndex((q) => !answers[q.id]);
    return first === -1 ? 0 : first;
  });

  if (finished) {
    return (
      <Summary
        lesson={lesson}
        answers={answers}
        onRetake={() => { setCursor(0); onRetake(); }}
        onReviewModule={onReviewModule}
        onBackToModules={onBackToModules}
      />
    );
  }

  const q = qs[cursor];
  const saved = answers[q.id];
  const lastQ = cursor === qs.length - 1;

  return (
    <motion.div key={q.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="mb-2 flex items-center justify-between text-xs text-zinc-400 lg:text-sm">
          <span className="font-medium uppercase tracking-wide text-violet-300">Active Recall</span>
          <span>Question {cursor + 1} / {qs.length}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${((cursor + (saved ? 1 : 0)) / qs.length) * 100}%` }} />
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#111218] p-5 md:p-6">
        {q.type === "multiple_choice" ? (
          <MultipleChoiceCard question={q} saved={saved} onAnswer={(a) => onAnswer(q.id, a)} />
        ) : (
          <SequenceOrderCard question={q} saved={saved} onAnswer={(a) => onAnswer(q.id, a)} />
        )}
      </div>

      {saved && (
        <div className="flex justify-end">
          {lastQ ? (
            <button onClick={onFinish} className="flex items-center gap-2 rounded-lg bg-violet-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-400">
              <Flag size={15} /> See results
            </button>
          ) : (
            <button onClick={() => setCursor((c) => c + 1)} className="flex items-center gap-2 rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400">
              Next question <ArrowRight size={15} />
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}

function Summary({
  lesson,
  answers,
  onRetake,
  onReviewModule,
  onBackToModules,
}: {
  lesson: LessonPlan;
  answers: Record<string, QuizAnswerState>;
  onRetake: () => void;
  onReviewModule: (i: number) => void;
  onBackToModules: () => void;
}) {
  const total = lesson.quizzes.length;
  const correct = lesson.quizzes.filter((q) => answers[q.id]?.correct).length;
  const pct = total ? Math.round((correct / total) * 100) : 0;
  const weakIds = Array.from(new Set(lesson.quizzes.filter((q) => !answers[q.id]?.correct).map((q) => q.moduleId)));
  const weak = weakIds
    .map((id) => ({ idx: lesson.modules.findIndex((m) => m.id === id), missed: lesson.quizzes.filter((q) => q.moduleId === id && !answers[q.id]?.correct).length }))
    .filter((w) => w.idx >= 0);

  const R = 52;
  const C = 2 * Math.PI * R;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#111218] p-8 text-center">
        <div className="relative h-32 w-32">
          <svg viewBox="0 0 120 120" className="-rotate-90">
            <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
            <motion.circle
              cx="60" cy="60" r={R} fill="none" stroke="url(#g)" strokeWidth="9" strokeLinecap="round"
              strokeDasharray={C}
              initial={{ strokeDashoffset: C }}
              animate={{ strokeDashoffset: C * (1 - pct / 100) }}
              transition={{ duration: 1 }}
            />
            <defs>
              <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#a78bfa" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex items-center justify-center text-3xl font-semibold text-white">{pct}%</div>
        </div>
        <h2 className="mt-4 flex items-center gap-2 text-2xl font-semibold text-white lg:text-3xl">
          <Trophy size={24} className="text-amber-300" />
          {correct} of {total} correct
        </h2>
        <p className="study-prose mt-2 text-zinc-300">
          {pct === 100 ? "Perfect recall! You've mastered this lesson." : pct >= 60 ? "Solid progress. Review the weak spots below." : "Good start. Revisit the modules below and try again."}
        </p>
      </div>

      {weak.length > 0 && (
        <div className="rounded-2xl border border-amber-400/20 bg-amber-500/[0.05] p-6">
          <h3 className="mb-4 flex items-center gap-2 text-xl font-semibold text-amber-100"><Target size={20} /> Review weak concepts</h3>
          <div className="space-y-3">
            {weak.map((w) => (
              <button
                key={w.idx}
                onClick={() => onReviewModule(w.idx)}
                className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#111218] px-5 py-4 text-left transition hover:border-amber-400/40"
              >
                <span>
                  <span className="block text-lg font-medium text-zinc-100">{lesson.modules[w.idx].title}</span>
                  <span className="text-sm text-zinc-400">{w.missed} missed question{w.missed > 1 ? "s" : ""}</span>
                </span>
                <ArrowRight size={18} className="text-amber-300" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={onRetake} className="flex items-center gap-2 rounded-lg bg-violet-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-400">
          <RotateCcw size={15} /> Retake quiz
        </button>
        <button onClick={onBackToModules} className="rounded-lg border border-white/10 px-5 py-2.5 text-sm text-zinc-300 hover:bg-white/[0.06]">
          Back to modules
        </button>
      </div>
    </motion.div>
  );
}
