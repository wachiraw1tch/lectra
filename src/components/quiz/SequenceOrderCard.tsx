"use client";

import { useState } from "react";
import { AnimatePresence, motion, Reorder } from "framer-motion";
import { ArrowDown, ArrowUp, Check, CheckCircle2, GripVertical, X } from "lucide-react";
import type { QuizAnswerState, SequenceOrderQuestion } from "@/types/lesson";
import { InlineRich } from "@/components/ui/RichText";

/** Deterministic shuffle that is guaranteed to differ from the correct order. */
function shuffleOrder(q: SequenceOrderQuestion): string[] {
  const ids = [...q.correctOrder];
  let seed = 0;
  for (const ch of q.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  for (let i = ids.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  if (ids.every((id, i) => id === q.correctOrder[i])) ids.push(ids.shift() as string);
  return ids;
}

export function SequenceOrderCard({
  question,
  saved,
  onAnswer,
}: {
  question: SequenceOrderQuestion;
  saved?: QuizAnswerState;
  onAnswer: (a: QuizAnswerState) => void;
}) {
  const answered = saved !== undefined;
  const [order, setOrder] = useState<string[]>(() =>
    saved && Array.isArray(saved.answer) ? saved.answer : shuffleOrder(question),
  );
  const label = (id: string) => question.items.find((i) => i.id === id)?.label ?? id;

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  };

  const check = () => {
    const correct = order.every((id, i) => id === question.correctOrder[i]);
    onAnswer({ answer: order, correct });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-300/80">
          Sequence Ordering
        </span>
        <h3 className="study-heading font-semibold text-white">
          <InlineRich text={question.prompt} />
        </h3>
        {!answered && (
          <p className="study-badge text-zinc-400">
            ลากเพื่อจัดเรียง หรือใช้ปุ่มลูกศรขึ้น/ลง แล้วกด Check Order
          </p>
        )}
      </div>

      <Reorder.Group
        axis="y"
        values={order}
        onReorder={answered ? () => {} : setOrder}
        className="space-y-2.5"
      >
        {order.map((id, i) => {
          const ok = answered && id === question.correctOrder[i];
          const bad = answered && !ok;
          return (
            <Reorder.Item
              key={id}
              value={id}
              dragListener={!answered}
              className={`flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 transition ${
                ok
                  ? "border-emerald-400/55 bg-emerald-500/[0.11]"
                  : bad
                    ? "border-rose-400/55 bg-rose-500/[0.11]"
                    : "border-white/[0.09] bg-[#0a0b12]/80 hover:border-indigo-400/40"
              } ${answered ? "" : "cursor-grab active:cursor-grabbing active:shadow-xl"}`}
            >
              {answered ? (
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                    ok
                      ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                      : "border-rose-400/50 bg-rose-500/20 text-rose-200"
                  }`}
                >
                  {ok ? <Check size={15} strokeWidth={2.5} /> : <X size={15} strokeWidth={2.5} />}
                </span>
              ) : (
                <GripVertical size={17} className="shrink-0 text-zinc-600" />
              )}

              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] font-mono text-sm font-semibold text-zinc-200">
                {i + 1}
              </span>

              <span className="study-prose min-w-0 flex-1 text-zinc-100">
                <InlineRich text={label(id)} />
              </span>

              {!answered && (
                <span className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    aria-label="Move up"
                    className="rounded-lg border border-white/[0.08] bg-white/[0.04] p-1.5 text-zinc-300 transition hover:border-white/20 hover:bg-white/10 disabled:opacity-25"
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === order.length - 1}
                    aria-label="Move down"
                    className="rounded-lg border border-white/[0.08] bg-white/[0.04] p-1.5 text-zinc-300 transition hover:border-white/20 hover:bg-white/10 disabled:opacity-25"
                  >
                    <ArrowDown size={15} />
                  </button>
                </span>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>

      {!answered && (
        <button
          type="button"
          onClick={check}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-6 py-3 text-base font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_20px_-6px_rgba(99,102,241,0.55)] transition hover:brightness-110 active:scale-[0.99]"
        >
          <CheckCircle2 size={17} />
          Check Order
        </button>
      )}

      <AnimatePresence initial={false}>
        {answered && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {!saved.correct && (
              <div className="study-prose rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.07] p-5">
                <div className="study-badge mb-2 font-semibold uppercase tracking-wider text-emerald-300">
                  ลำดับที่ถูกต้อง / Correct order
                </div>
                <ol className="list-decimal space-y-2 pl-6 text-emerald-50">
                  {question.correctOrder.map((id) => (
                    <li key={id}>
                      <InlineRich text={label(id)} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {question.explanation && (
              <div className="study-prose rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 text-zinc-200">
                <InlineRich text={question.explanation} />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
