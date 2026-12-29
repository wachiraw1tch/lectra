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
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider"
              style={{
                borderColor: "var(--accent-border)",
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent-ink)",
              }}
            >
              <ListChecks size={13} style={{ color: "var(--accent)" }} />
              Active Recall
            </span>
            {relatedModule && (
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1 text-xs text-[var(--text-secondary)]">
                {cleanMathText(relatedModule.title)}
              </span>
            )}
          </div>
          <span className="font-mono text-sm font-medium text-[var(--text-muted)]">
            Question <span className="font-semibold text-[var(--text-primary)]">{cursor + 1}</span> /{" "}
            {qs.length}
          </span>
        </div>

        {/* Segmented progress bar */}
        <div className="flex gap-1.5">
          {qs.map((item, i) => {
            const ans = answers[item.id];
            const isCurrent = i === cursor;
            const bg = ans
              ? ans.correct
                ? "var(--success)"
                : "var(--danger)"
              : isCurrent
                ? "var(--accent)"
                : "var(--bg-progress-track)";
            return (
              <div
                key={item.id}
                style={{
                  backgroundColor: bg,
                  boxShadow: isCurrent ? "0 0 0 2px var(--accent-ring)" : undefined,
                }}
                className="h-2 flex-1 rounded-full transition-all duration-300"
              />
            );
          })}
        </div>
      </div>

      {/* Question Card */}
      <div className="lectra-card relative overflow-hidden rounded-3xl border border-[var(--border-card)] p-6 sm:p-8">
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ background: "var(--accent)" }}
        />
        {q.type === "multiple_choice" ? (
          <MultipleChoiceCard question={q} saved={saved} onAnswer={(a) => onAnswer(q.id, a)} />
        ) : (
          <SequenceOrderCard question={q} saved={saved} onAnswer={(a) => onAnswer(q.id, a)} />
        )}
      </div>

      {/* Footer navigation */}
      <div className="lectra-no-print flex items-center justify-between print:hidden">
        <button
          type="button"
          onClick={onBackToModules}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-4 py-2.5 text-sm font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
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
                className="lectra-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-base font-semibold transition active:scale-[0.99]"
              >
                <Flag size={16} />
                See results
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCursor((c) => c + 1)}
                className="lectra-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-base font-semibold transition active:scale-[0.99]"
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
      {/* Celebratory editorial score card */}
      <div className="lectra-card relative flex flex-col items-center overflow-hidden rounded-3xl border border-[var(--border-card)] p-8 text-center sm:p-10">
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ background: isPerfect ? "var(--success-bar)" : "var(--accent)" }}
        />

        <div className="relative h-36 w-36">
          <svg
            viewBox="0 0 140 140"
            className="-rotate-90"
            style={{ filter: "var(--quiz-ring-glow)" }}
          >
            <circle
              cx="70"
              cy="70"
              r={R}
              fill="none"
              stroke="var(--quiz-ring-track)"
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
                <stop
                  offset="0%"
                  stopColor={isPerfect ? "var(--quiz-ring-perfect-start)" : "var(--quiz-ring-start)"}
                />
                <stop
                  offset="100%"
                  stopColor={isPerfect ? "var(--quiz-ring-perfect-end)" : "var(--quiz-ring-end)"}
                />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-3xl font-bold text-[var(--text-primary)]">{pct}%</span>
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Score
            </span>
          </div>
        </div>

        <div
          className="mt-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-semibold"
          style={
            isPerfect
              ? {
                  borderColor: "var(--success-border)",
                  backgroundColor: "var(--success-soft)",
                  color: "var(--success-ink)",
                }
              : {
                  borderColor: "var(--accent-border)",
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent-ink)",
                }
          }
        >
          {isPerfect ? (
            <>
              <Sparkles size={13} style={{ color: "var(--success)" }} />
              Mastery Unlocked
            </>
          ) : (
            <>
              <Award size={13} style={{ color: "var(--accent)" }} />
              Quiz Complete
            </>
          )}
        </div>

        <h2 className="mt-3 flex items-center gap-2.5 text-2xl font-bold text-[var(--text-primary)] lg:text-3xl">
          <Trophy
            size={24}
            style={{ color: isPerfect ? "var(--success)" : "var(--warning)" }}
          />
          {correct} of {total} correct
        </h2>

        <p className="study-prose mt-2 max-w-2xl text-[var(--text-secondary)]">
          {isPerfect
            ? "ยอดเยี่ยมมาก! คุณเข้าใจเนื้อหาครบถ้วนและพร้อมสอบแล้ว"
            : pct >= 60
              ? "ทำได้ดีมาก! ทบทวนหัวข้อที่ยังพลาดด้านล่างอีกนิดก็จะแม่นขึ้นทันที"
              : "เริ่มต้นได้ดี ลองกดกลับไปทบทวนบทเรียนด้านล่างแล้วลองทำอีกครั้งได้เลย"}
        </p>

        {/* Compact stat strip */}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <div
            className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold"
            style={{
              borderColor: "var(--success-border)",
              backgroundColor: "var(--success-soft)",
              color: "var(--success-ink)",
            }}
          >
            <CheckCircle2 size={15} style={{ color: "var(--success)" }} />
            {correct} Correct
          </div>
          <div
            className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold"
            style={{
              borderColor: "var(--danger-border)",
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger-ink)",
            }}
          >
            <XCircle size={15} style={{ color: "var(--danger)" }} />
            {missed} To review
          </div>
        </div>
      </div>

      {/* Review weak concepts */}
      {weak.length > 0 && (
        <div className="lectra-card relative overflow-hidden rounded-3xl border border-[var(--border-card)] p-6 sm:p-7">
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-[3px]"
            style={{ background: "var(--warning-bar)" }}
          />
          <h3
            className="mb-4 flex items-center gap-2 text-xl font-semibold"
            style={{ color: "var(--warning-ink)" }}
          >
            <Target size={20} style={{ color: "var(--warning)" }} />
            Review weak concepts
          </h3>
          <div className="space-y-3">
            {weak.map((w) => (
              <button
                key={w.idx}
                type="button"
                onClick={() => onReviewModule(w.idx)}
                className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-5 py-4 text-left transition hover:border-[var(--warning-border)] hover:bg-[var(--warning-soft)]"
              >
                <div>
                  <span className="block text-lg font-semibold text-[var(--text-primary)]">
                    {cleanMathText(lesson.modules[w.idx].title)}
                  </span>
                  <span className="mt-0.5 block text-sm text-[var(--text-secondary)]">
                    {w.missed} missed question{w.missed > 1 ? "s" : ""} · Jump to module
                  </span>
                </div>
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition group-hover:translate-x-0.5"
                  style={{
                    borderColor: "var(--warning-border)",
                    backgroundColor: "var(--warning-soft)",
                    color: "var(--warning-ink)",
                  }}
                >
                  <ArrowRight size={17} />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="lectra-no-print flex flex-wrap justify-center gap-3 print:hidden">
        <button
          type="button"
          onClick={onRetake}
          className="lectra-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-base font-semibold transition active:scale-[0.99]"
        >
          <RotateCcw size={16} />
          Retake quiz
        </button>
        <button
          type="button"
          onClick={onBackToModules}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-6 py-3 text-base font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
        >
          Back to modules
        </button>
      </div>
    </motion.div>
  );
}
