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
        <span
          className="text-xs font-semibold uppercase tracking-[0.14em]"
          style={{ color: "var(--plum-ink)" }}
        >
          Sequence Ordering
        </span>
        <h3 className="study-heading font-semibold text-[var(--text-primary)]">
          <InlineRich text={question.prompt} />
        </h3>
        {!answered && (
          <p className="study-badge text-[var(--text-secondary)]">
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
              style={
                ok
                  ? {
                      borderColor: "var(--success-border)",
                      backgroundColor: "var(--success-soft)",
                    }
                  : bad
                    ? {
                        borderColor: "var(--danger-border)",
                        backgroundColor: "var(--danger-soft)",
                      }
                    : {
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-card-subtle)",
                      }
              }
              className={`flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 transition ${
                answered
                  ? ""
                  : "cursor-grab hover:border-[var(--accent-border-strong)] active:cursor-grabbing active:shadow-lg"
              }`}
            >
              {answered ? (
                <span
                  style={
                    ok
                      ? {
                          borderColor: "var(--success)",
                          backgroundColor: "var(--success)",
                          color: "var(--text-on-accent)",
                        }
                      : {
                          borderColor: "var(--danger)",
                          backgroundColor: "var(--danger)",
                          color: "var(--text-on-accent)",
                        }
                  }
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                >
                  {ok ? <Check size={15} strokeWidth={2.5} /> : <X size={15} strokeWidth={2.5} />}
                </span>
              ) : (
                <GripVertical size={17} className="shrink-0 text-[var(--text-muted)]" />
              )}

              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] font-mono text-sm font-semibold text-[var(--text-primary)]">
                {i + 1}
              </span>

              <span className="study-prose min-w-0 flex-1 text-[var(--text-primary)]">
                <InlineRich text={label(id)} />
              </span>

              {!answered && (
                <span className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    aria-label="Move up"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === order.length - 1}
                    aria-label="Move down"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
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
          className="lectra-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-base font-semibold transition active:scale-[0.99]"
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
              <div
                className="study-prose rounded-2xl border p-5"
                style={{
                  borderColor: "var(--success-border)",
                  backgroundColor: "var(--success-soft)",
                }}
              >
                <div
                  className="study-badge mb-2 font-semibold uppercase tracking-wider"
                  style={{ color: "var(--success-ink)" }}
                >
                  ลำดับที่ถูกต้อง / Correct order
                </div>
                <ol className="list-decimal space-y-2 pl-6 text-[var(--text-primary)]">
                  {question.correctOrder.map((id) => (
                    <li key={id}>
                      <InlineRich text={label(id)} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {question.explanation && (
              <div className="lectra-inset study-prose rounded-2xl border border-[var(--border-subtle)] p-5 text-[var(--text-primary)]">
                <InlineRich text={question.explanation} />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
