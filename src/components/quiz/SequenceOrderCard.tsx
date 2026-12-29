"use client";

import { useState } from "react";
import { Reorder } from "framer-motion";
import { ArrowDown, ArrowUp, Check, GripVertical, X } from "lucide-react";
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
    <div className="space-y-4">
      <h3 className="study-heading font-semibold text-white">
        <InlineRich text={question.prompt} />
      </h3>
      {!answered && <p className="study-badge text-zinc-400">ลากเพื่อจัดเรียง หรือใช้ปุ่มลูกศร แล้วกด Check Order</p>}

      <Reorder.Group axis="y" values={order} onReorder={answered ? () => {} : setOrder} className="space-y-2">
        {order.map((id, i) => {
          const ok = answered && id === question.correctOrder[i];
          const bad = answered && !ok;
          return (
            <Reorder.Item
              key={id}
              value={id}
              dragListener={!answered}
              className={`flex items-center gap-3 rounded-xl border bg-[#13141c] px-3 py-3 ${
                ok ? "border-emerald-400/50 bg-emerald-500/10" : bad ? "border-red-400/50 bg-red-500/10" : "border-white/10"
              } ${answered ? "" : "cursor-grab active:cursor-grabbing"}`}
            >
              {answered ? (
                ok ? <Check size={16} className="text-emerald-300" /> : <X size={16} className="text-red-300" />
              ) : (
                <GripVertical size={16} className="text-zinc-600" />
              )}
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm text-zinc-300">{i + 1}</span>
              <span className="study-prose flex-1 text-zinc-100"><InlineRich text={label(id)} /></span>
              {!answered && (
                <span className="flex gap-1">
                  <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" className="rounded-md p-1.5 text-zinc-400 hover:bg-white/10 disabled:opacity-25"><ArrowUp size={14} /></button>
                  <button onClick={() => move(i, 1)} disabled={i === order.length - 1} aria-label="Move down" className="rounded-md p-1.5 text-zinc-400 hover:bg-white/10 disabled:opacity-25"><ArrowDown size={14} /></button>
                </span>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>

      {!answered && (
        <button onClick={check} className="rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400">
          Check Order
        </button>
      )}

      {answered && (
        <div className="space-y-4">
          {!saved.correct && (
            <div className="study-prose rounded-xl border border-white/10 bg-white/[0.03] p-5">
              <div className="mb-2 text-sm font-semibold uppercase tracking-wide text-emerald-300">Correct order</div>
              <ol className="list-decimal space-y-2 pl-6 text-zinc-200">
                {question.correctOrder.map((id) => <li key={id}><InlineRich text={label(id)} /></li>)}
              </ol>
            </div>
          )}
          {question.explanation && (
            <p className="study-prose text-zinc-200"><InlineRich text={question.explanation} /></p>
          )}
        </div>
      )}
    </div>
  );
}
