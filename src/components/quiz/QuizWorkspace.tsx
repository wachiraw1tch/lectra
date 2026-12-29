"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCheck,
  CheckCircle2,
  Flag,
  Flame,
  ListChecks,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import type {
  LessonPlan,
  QuestionQuizStats,
  QuizAnswerState,
  QuizQuestion,
} from "@/types/lesson";
import { isQuestionWeakSpot } from "@/lib/storage/lessonDb";
import { cleanMathText } from "@/components/ui/RichText";
import { MultipleChoiceCard } from "./MultipleChoiceCard";
import { SequenceOrderCard } from "./SequenceOrderCard";

export function QuizWorkspace({
  lesson,
  answers,
  finished,
  quizStats,
  onAnswer,
  onDrillAnswer,
  onMarkMastered,
  onFinish,
  onRetake,
  onReviewModule,
  onBackToModules,
}: {
  lesson: LessonPlan;
  answers: Record<string, QuizAnswerState>;
  finished: boolean;
  quizStats?: Record<string, QuestionQuizStats>;
  onAnswer: (questionId: string, a: QuizAnswerState) => void;
  onDrillAnswer?: (questionId: string, correct: boolean) => void;
  onMarkMastered?: (questionId: string) => void;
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

  // Weak-Spot Drill state
  const [quizMode, setQuizMode] = useState<"all" | "weak">("all");
  const [drillIds, setDrillIds] = useState<string[]>([]);
  const [drillCursor, setDrillCursor] = useState(0);
  const [drillAnswers, setDrillAnswers] = useState<Record<string, QuizAnswerState>>({});
  const [drillFinished, setDrillFinished] = useState(false);
  const [drillRound, setDrillRound] = useState(0);

  const weakQuestions = qs.filter((q) => isQuestionWeakSpot(quizStats?.[q.id], answers[q.id]));
  const weakCount = weakQuestions.length;

  const startWeakDrill = () => {
    const ids = weakQuestions.map((q) => q.id);
    if (ids.length === 0) {
      setQuizMode("all");
      return;
    }
    setDrillIds(ids);
    setDrillAnswers({});
    setDrillCursor(0);
    setDrillFinished(false);
    setDrillRound((r) => r + 1);
    setQuizMode("weak");
  };

  const showModeBar = weakCount > 0 || quizMode === "weak";

  const modeBar = showModeBar ? (
    <div className="lectra-no-print mx-auto mb-5 flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 print:hidden">
      <div
        role="tablist"
        aria-label="Quiz mode"
        className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-segmented-track)] p-0.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={quizMode === "all"}
          onClick={() => setQuizMode("all")}
          className={`inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-semibold transition ${
            quizMode === "all"
              ? "bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-[var(--shadow-control)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          <ListChecks size={13} />
          All Questions ({qs.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={quizMode === "weak"}
          onClick={() => {
            if (quizMode !== "weak") startWeakDrill();
          }}
          disabled={weakCount === 0 && quizMode !== "weak"}
          className={`inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
            quizMode === "weak"
              ? "bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-[var(--shadow-control)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Flame size={13} style={{ color: weakCount > 0 ? "var(--warning)" : undefined }} />
          Weak Spots
          <span
            className="rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold"
            style={
              weakCount > 0
                ? {
                    backgroundColor: "var(--warning-soft)",
                    color: "var(--warning-ink)",
                  }
                : {
                    backgroundColor: "var(--success-soft)",
                    color: "var(--success-ink)",
                  }
            }
          >
            {weakCount}
          </span>
        </button>
      </div>

      {quizMode === "all" && weakCount > 0 && (
        <button
          type="button"
          onClick={startWeakDrill}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition hover:opacity-95"
          style={{
            borderColor: "var(--warning-border)",
            backgroundColor: "var(--warning-soft)",
            color: "var(--warning-ink)",
          }}
        >
          <Target size={13} style={{ color: "var(--warning)" }} />
          Review Weak Spots
        </button>
      )}
    </div>
  ) : null;

  // Targeted Weak-Spot Drill Mode
  if (quizMode === "weak") {
    const drillQuestions = drillIds
      .map((id) => qs.find((q) => q.id === id))
      .filter((q): q is QuizQuestion => Boolean(q));

    if (drillFinished || drillQuestions.length === 0) {
      const drillCorrect = drillQuestions.filter((q) => drillAnswers[q.id]?.correct).length;
      return (
        <div>
          {modeBar}
          <WeakDrillSummary
            total={drillQuestions.length}
            correct={drillCorrect}
            remainingWeak={weakCount}
            onDrillRemaining={startWeakDrill}
            onBackToAll={() => setQuizMode("all")}
            onBackToModules={onBackToModules}
          />
        </div>
      );
    }

    const safeIdx = Math.min(drillCursor, drillQuestions.length - 1);
    const q = drillQuestions[safeIdx];
    const saved = drillAnswers[q.id];
    const lastDrillQ = safeIdx === drillQuestions.length - 1;
    const relatedModule = lesson.modules.find((m) => m.id === q.moduleId);
    const stat = quizStats?.[q.id];
    const streak = stat?.consecutiveCorrectSinceWrong ?? 0;
    const isCleared = !isQuestionWeakSpot(stat, answers[q.id]);

    return (
      <div>
        {modeBar}
        <motion.div
          key={`drill-${drillRound}-${q.id}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
          className="mx-auto w-full max-w-4xl space-y-6"
        >
          {/* Drill progress header */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider"
                  style={{
                    borderColor: "var(--warning-border)",
                    backgroundColor: "var(--warning-soft)",
                    color: "var(--warning-ink)",
                  }}
                >
                  <Flame size={13} style={{ color: "var(--warning)" }} />
                  Weak-Spot Drill
                </span>
                {relatedModule && (
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1 text-xs text-[var(--text-secondary)]">
                    {cleanMathText(relatedModule.title)}
                  </span>
                )}
              </div>
              <span className="font-mono text-sm font-medium text-[var(--text-muted)]">
                Question{" "}
                <span className="font-semibold text-[var(--text-primary)]">{safeIdx + 1}</span> /{" "}
                {drillQuestions.length}
              </span>
            </div>

            {/* Segmented progress bar */}
            <div className="flex gap-1.5">
              {drillQuestions.map((item, i) => {
                const ans = drillAnswers[item.id];
                const isCurrent = i === safeIdx;
                const bg = ans
                  ? ans.correct
                    ? "var(--success)"
                    : "var(--danger)"
                  : isCurrent
                    ? "var(--warning)"
                    : "var(--bg-progress-track)";
                return (
                  <div
                    key={item.id}
                    style={{
                      backgroundColor: bg,
                      boxShadow: isCurrent ? "0 0 0 2px var(--warning-border)" : undefined,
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
              style={{ background: isCleared ? "var(--success-bar)" : "var(--warning-bar)" }}
            />

            {/* Mastery status strip */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] pb-4">
              {isCleared ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold"
                  style={{
                    borderColor: "var(--success-border)",
                    backgroundColor: "var(--success-soft)",
                    color: "var(--success-ink)",
                  }}
                >
                  <CheckCircle2 size={13} style={{ color: "var(--success)" }} />
                  Cleared from Weak Spots!
                </span>
              ) : (
                <>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
                    style={{
                      borderColor: "var(--warning-border)",
                      backgroundColor: "var(--warning-soft)",
                      color: "var(--warning-ink)",
                    }}
                  >
                    <AlertTriangle size={13} style={{ color: "var(--warning)" }} />
                    Missed {stat?.wrongCount ?? 1}× · {streak}/2 correct to clear
                  </span>
                  {onMarkMastered && (
                    <button
                      type="button"
                      onClick={() => onMarkMastered(q.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--success-border)] hover:bg-[var(--success-soft)] hover:text-[var(--success-ink)]"
                    >
                      <CheckCheck size={13} />
                      Mark mastered
                    </button>
                  )}
                </>
              )}
            </div>

            {q.type === "multiple_choice" ? (
              <MultipleChoiceCard
                key={`drill-${drillRound}-${q.id}`}
                question={q}
                saved={saved}
                onAnswer={(a) => {
                  setDrillAnswers((prev) => ({ ...prev, [q.id]: a }));
                  onDrillAnswer?.(q.id, a.correct);
                }}
              />
            ) : (
              <SequenceOrderCard
                key={`drill-${drillRound}-${q.id}`}
                question={q}
                saved={saved}
                onAnswer={(a) => {
                  setDrillAnswers((prev) => ({ ...prev, [q.id]: a }));
                  onDrillAnswer?.(q.id, a.correct);
                }}
              />
            )}
          </div>

          {/* Footer navigation */}
          <div className="lectra-no-print flex items-center justify-between print:hidden">
            <button
              type="button"
              onClick={() => setQuizMode("all")}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-4 py-2.5 text-sm font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft size={15} />
              Exit drill
            </button>

            {saved && (
              <div>
                {lastDrillQ ? (
                  <button
                    type="button"
                    onClick={() => setDrillFinished(true)}
                    className="lectra-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-base font-semibold transition active:scale-[0.99]"
                  >
                    <Flag size={16} />
                    Finish drill
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDrillCursor((c) => c + 1)}
                    className="lectra-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-base font-semibold transition active:scale-[0.99]"
                  >
                    Next weak spot
                    <ArrowRight size={16} />
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  if (finished) {
    return (
      <div>
        {modeBar}
        <Summary
          lesson={lesson}
          answers={answers}
          weakCount={weakCount}
          onStartWeakDrill={startWeakDrill}
          onRetake={() => {
            setCursor(0);
            onRetake();
          }}
          onReviewModule={onReviewModule}
          onBackToModules={onBackToModules}
        />
      </div>
    );
  }

  const q = qs[cursor];
  const saved = answers[q.id];
  const lastQ = cursor === qs.length - 1;
  const relatedModule = lesson.modules.find((m) => m.id === q.moduleId);

  return (
    <div>
      {modeBar}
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
    </div>
  );
}

function WeakDrillSummary({
  total,
  correct,
  remainingWeak,
  onDrillRemaining,
  onBackToAll,
  onBackToModules,
}: {
  total: number;
  correct: number;
  remainingWeak: number;
  onDrillRemaining: () => void;
  onBackToAll: () => void;
  onBackToModules: () => void;
}) {
  const allCleared = remainingWeak === 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="mx-auto w-full max-w-4xl space-y-6"
    >
      <div className="lectra-card relative flex flex-col items-center overflow-hidden rounded-3xl border border-[var(--border-card)] p-8 text-center sm:p-10">
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ background: allCleared ? "var(--success-bar)" : "var(--warning-bar)" }}
        />

        <div
          className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-semibold"
          style={
            allCleared
              ? {
                  borderColor: "var(--success-border)",
                  backgroundColor: "var(--success-soft)",
                  color: "var(--success-ink)",
                }
              : {
                  borderColor: "var(--warning-border)",
                  backgroundColor: "var(--warning-soft)",
                  color: "var(--warning-ink)",
                }
          }
        >
          {allCleared ? (
            <>
              <Sparkles size={13} style={{ color: "var(--success)" }} />
              All weak spots cleared!
            </>
          ) : (
            <>
              <Flame size={13} style={{ color: "var(--warning)" }} />
              Weak-Spot Drill Complete
            </>
          )}
        </div>

        <h2 className="mt-4 text-2xl font-bold text-[var(--text-primary)] lg:text-3xl">
          {correct} of {total} correct in this pass
        </h2>

        <p className="study-prose mt-2 max-w-2xl text-[var(--text-secondary)]">
          {allCleared
            ? "สุดยอด! คุณเก็บจุดที่เคยพลาดได้ครบหมดแล้ว ทุกข้อถูกปลดออกจาก Weak Spots เรียบร้อย"
            : `ยังเหลืออีก ${remainingWeak} ข้อที่ต้องตอบถูกติดกันครบ 2 ครั้งเพื่อปลดออกจาก Weak Spots`}
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {remainingWeak > 0 && (
            <button
              type="button"
              onClick={onDrillRemaining}
              className="lectra-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-base font-semibold transition active:scale-[0.99]"
            >
              <Target size={16} />
              Drill remaining ({remainingWeak})
            </button>
          )}
          <button
            type="button"
            onClick={onBackToAll}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-5 py-3 text-base font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
          >
            Back to all questions
          </button>
          <button
            type="button"
            onClick={onBackToModules}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-5 py-3 text-base font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
          >
            Back to modules
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function Summary({
  lesson,
  answers,
  weakCount,
  onStartWeakDrill,
  onRetake,
  onReviewModule,
  onBackToModules,
}: {
  lesson: LessonPlan;
  answers: Record<string, QuizAnswerState>;
  weakCount: number;
  onStartWeakDrill: () => void;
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
        {weakCount > 0 && (
          <button
            type="button"
            onClick={onStartWeakDrill}
            className="inline-flex items-center gap-2 rounded-xl border px-6 py-3 text-base font-semibold transition hover:opacity-95 active:scale-[0.99]"
            style={{
              borderColor: "var(--warning-border)",
              backgroundColor: "var(--warning-soft)",
              color: "var(--warning-ink)",
            }}
          >
            <Flame size={16} style={{ color: "var(--warning)" }} />
            Review Weak Spots ({weakCount})
          </button>
        )}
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
