"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Flag,
  ListChecks,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import type { LessonPlan, QuizAnswerState } from "@/types/lesson";
import { cleanMathText } from "@/components/ui/RichText";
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
        onRetake={() => {
          setCursor(0);
          onRetake();
        }}
        onReviewModule={onReviewModule}
        onBackToModules={onBackToModules}
      />
    );
  }

  const q = qs[cursor];
  const saved = answers[q.id];
  const lastQ = cursor === qs.length - 1;
  const relatedModule = lesson.modules.find((m) => m.id === q.moduleId);

  return (
    <motion.div
      key={q.id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
      className="mx-auto w-full max-w-4xl space-y-6"
    >
      {/* Quiz progress header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-violet-200">
              <ListChecks size={13} />
              Active Recall
            </span>
            {relatedModule && (
              <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-zinc-400">
                {cleanMathText(relatedModule.title)}
              </span>
            )}
          </div>
          <span className="font-mono text-sm font-medium text-zinc-400">
            Question <span className="text-white">{cursor + 1}</span> / {qs.length}
          </span>
        </div>

        {/* Segmented progress bar */}
        <div className="flex gap-1.5">
          {qs.map((item, i) => {
            const ans = answers[item.id];
            const isCurrent = i === cursor;
            const tone = ans
              ? ans.correct
                ? "bg-emerald-400"
                : "bg-rose-400"
              : isCurrent
                ? "bg-gradient-to-r from-indigo-400 to-violet-400"
                : "bg-white/[0.09]";
            return (
              <div
                key={item.id}
                className={`h-2 flex-1 rounded-full transition-all duration-300 ${tone} ${
                  isCurrent ? "ring-2 ring-violet-400/30" : ""
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Question Card */}
      <div className="lectra-card relative overflow-hidden rounded-3xl border border-white/[0.09] p-6 sm:p-8">
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-violet-400/80 via-indigo-400/50 to-transparent"
        />
        {q.type === "multiple_choice" ? (
          <MultipleChoiceCard question={q} saved={saved} onAnswer={(a) => onAnswer(q.id, a)} />
        ) : (
          <SequenceOrderCard question={q} saved={saved} onAnswer={(a) => onAnswer(q.id, a)} />
        )}
      </div>

      {/* Footer navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToModules}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-zinc-400 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
        >
          <ArrowLeft size={15} />
          Back to modules
        </button>

        {saved && (
          <div>
            {lastQ ? (
              <button
                type="button"
                onClick={onFinish}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-6 py-3 text-base font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_6px_20px_-6px_rgba(139,92,246,0.6)] transition hover:brightness-110 active:scale-[0.99]"
              >
                <Flag size={16} />
                See results
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCursor((c) => c + 1)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-6 py-3 text-base font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_6px_20px_-6px_rgba(99,102,241,0.6)] transition hover:brightness-110 active:scale-[0.99]"
              >
                Next question
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        )}
      </div>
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
  const missed = total - correct;
  const pct = total ? Math.round((correct / total) * 100) : 0;
  const weakIds = Array.from(
    new Set(lesson.quizzes.filter((q) => !answers[q.id]?.correct).map((q) => q.moduleId)),
  );
  const weak = weakIds
    .map((id) => ({
      idx: lesson.modules.findIndex((m) => m.id === id),
      missed: lesson.quizzes.filter((q) => q.moduleId === id && !answers[q.id]?.correct).length,
    }))
    .filter((w) => w.idx >= 0);

  const R = 58;
  const C = 2 * Math.PI * R;
  const isPerfect = pct === 100;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="mx-auto w-full max-w-4xl space-y-6"
    >
      {/* Celebratory score card */}
      <div className="lectra-card relative flex flex-col items-center overflow-hidden rounded-3xl border border-white/[0.09] p-8 text-center sm:p-10">
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 h-48 w-96 rounded-full bg-indigo-500/15 blur-3xl"
        />

        <div className="relative h-36 w-36">
          <svg viewBox="0 0 140 140" className="-rotate-90 drop-shadow-[0_0_20px_rgba(99,102,241,0.35)]">
            <circle
              cx="70"
              cy="70"
              r={R}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="10"
            />
            <motion.circle
              cx="70"
              cy="70"
              r={R}
              fill="none"
              stroke="url(#lectra-quiz-ring)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={C}
              initial={{ strokeDashoffset: C }}
              animate={{ strokeDashoffset: C * (1 - pct / 100) }}
              transition={{ duration: 1, ease: "easeOut" }}
            />
            <defs>
              <linearGradient id="lectra-quiz-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={isPerfect ? "#34d399" : "#818cf8"} />
                <stop offset="100%" stopColor={isPerfect ? "#2dd4bf" : "#a78bfa"} />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-3xl font-bold text-white">{pct}%</span>
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Score
            </span>
          </div>
        </div>

        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 text-xs font-medium text-indigo-200">
          {isPerfect ? (
            <>
              <Sparkles size={13} className="text-emerald-300" />
              Mastery Unlocked
            </>
          ) : (
            <>
              <Award size={13} className="text-amber-300" />
              Quiz Complete
            </>
          )}
        </div>

        <h2 className="mt-3 flex items-center gap-2.5 text-2xl font-bold text-white lg:text-3xl">
          <Trophy size={24} className={isPerfect ? "text-emerald-300" : "text-amber-300"} />
          {correct} of {total} correct
        </h2>

        <p className="study-prose mt-2 max-w-2xl text-zinc-300">
          {isPerfect
            ? "ยอดเยี่ยมมาก! คุณเข้าใจเนื้อหาครบถ้วนและพร้อมสอบแล้ว"
            : pct >= 60
              ? "ทำได้ดีมาก! ทบทวนหัวข้อที่ยังพลาดด้านล่างอีกนิดก็จะแม่นขึ้นทันที"
              : "เริ่มต้นได้ดี ลองกดกลับไปทบทวนบทเรียนด้านล่างแล้วลองทำอีกครั้งได้เลย"}
        </p>

        {/* Compact stat strip */}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-200">
            <CheckCircle2 size={15} />
            {correct} Correct
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-200">
            <XCircle size={15} />
            {missed} To review
          </div>
        </div>
      </div>

      {/* Review weak concepts */}
      {weak.length > 0 && (
        <div className="lectra-card relative overflow-hidden rounded-3xl border border-amber-400/25 p-6 sm:p-7">
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-400/80 via-rose-400/40 to-transparent"
          />
          <h3 className="mb-4 flex items-center gap-2 text-xl font-semibold text-amber-100">
            <Target size={20} className="text-amber-300" />
            Review weak concepts
          </h3>
          <div className="space-y-3">
            {weak.map((w) => (
              <button
                key={w.idx}
                type="button"
                onClick={() => onReviewModule(w.idx)}
                className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0a0b11]/80 px-5 py-4 text-left transition hover:border-amber-400/45 hover:bg-amber-500/[0.06]"
              >
                <div>
                  <span className="block text-lg font-semibold text-zinc-100 group-hover:text-white">
                    {cleanMathText(lesson.modules[w.idx].title)}
                  </span>
                  <span className="mt-0.5 block text-sm text-zinc-400">
                    {w.missed} missed question{w.missed > 1 ? "s" : ""} · Jump to module
                  </span>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/10 text-amber-300 transition group-hover:translate-x-0.5">
                  <ArrowRight size={17} />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onRetake}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-6 py-3 text-base font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_20px_-6px_rgba(139,92,246,0.55)] transition hover:brightness-110"
        >
          <RotateCcw size={16} />
          Retake quiz
        </button>
        <button
          type="button"
          onClick={onBackToModules}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-6 py-3 text-base font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
        >
          Back to modules
        </button>
      </div>
    </motion.div>
  );
}
