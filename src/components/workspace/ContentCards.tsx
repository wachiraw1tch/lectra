import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Lightbulb,
  Puzzle,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { CommonPitfall, LessonModule, WorkedExample } from "@/types/lesson";
import { cleanMathText, InlineRich, RichText, stripLeadingBullet } from "@/components/ui/RichText";

function slideLabel(slides: number[]) {
  if (!slides.length) return null;
  const a = slides[0];
  const b = slides[slides.length - 1];
  return a === b ? `Slide ${a}` : `Slides ${a}–${b}`;
}

function cleanParagraph(raw: string): string {
  // If a paragraph is a single line with an accidental leading bullet, strip it;
  // preserve intentional multi-line bullet lists (RichText strips double markers automatically).
  if (!raw.includes("\n")) return stripLeadingBullet(raw);
  return raw.trim();
}

function cleanStepText(raw: string): string {
  return stripLeadingBullet(raw)
    .replace(/^(?:\*\*)?(?:step\s*\d+|ขั้น(?:ตอน)?ที่\s*\d+)\s*[:.)\-–]\s*(?:\*\*)?\s*/i, "")
    .trim();
}

export function CoreCard({ module }: { module: LessonModule }) {
  const label = slideLabel(module.sourceSlides);
  const cleanedPoints = module.coreContent.keyPoints
    .map((k) => stripLeadingBullet(k))
    .filter(Boolean);

  return (
    <section className="rounded-2xl border border-sky-400/20 bg-[#111218] p-6 lg:p-7">
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <span className="study-badge flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/15 px-3.5 py-1 font-semibold text-sky-200">
          <Puzzle size={16} /> จากสไลด์ / Core
        </span>
        {label && (
          <span className="study-badge rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-zinc-400">
            {label}
          </span>
        )}
      </div>
      <RichText text={module.coreContent.summary} />
      {cleanedPoints.length > 0 && (
        <div className="mt-4">
          <RichText text={cleanedPoints.map((k) => `- ${k}`).join("\n")} />
        </div>
      )}
    </section>
  );
}

export function ExtraCard({ module }: { module: LessonModule }) {
  const { gapIdentified, explanation, analogy } = module.extraContent;
  const detailedParagraphs = (module.detailedExplanation ?? [])
    .map(cleanParagraph)
    .filter(Boolean);

  return (
    <section className="rounded-2xl border border-emerald-400/20 bg-[#111218] p-6 lg:p-7">
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <span className="study-badge flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1 font-semibold text-emerald-200">
          <Sparkles size={16} /> สอนเสริม / Deep Dive
        </span>
      </div>
      {gapIdentified && (
        <div className="study-prose mb-4 rounded-xl border border-amber-400/20 bg-amber-500/[0.07] px-4 py-3.5 text-amber-200/95">
          <span className="font-semibold text-amber-100">Gap bridged: </span>
          <InlineRich text={stripLeadingBullet(gapIdentified)} />
        </div>
      )}
      {detailedParagraphs.length > 0 ? (
        <div className="space-y-4">
          {detailedParagraphs.map((para, i) => (
            <RichText key={i} text={para} />
          ))}
        </div>
      ) : (
        <RichText text={explanation} />
      )}
      {analogy && (
        <div className="mt-5 flex gap-3 rounded-xl bg-emerald-500/10 p-4">
          <Lightbulb size={20} className="mt-1.5 shrink-0 text-emerald-300" />
          <RichText text={stripLeadingBullet(analogy)} className="!text-emerald-100/95" />
        </div>
      )}
    </section>
  );
}

export function WorkedExampleCard({ example }: { example: WorkedExample }) {
  const steps = example.steps.map(cleanStepText).filter(Boolean);

  return (
    <section className="w-full rounded-2xl border border-indigo-400/25 bg-[#111218] p-6 lg:p-7">
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <span className="study-badge flex items-center gap-1.5 rounded-full border border-indigo-400/35 bg-indigo-500/15 px-3.5 py-1 font-semibold text-indigo-200">
          <Calculator size={16} /> ตัวอย่างพาทำทีละขั้น / Worked Example
        </span>
      </div>

      {example.title && (
        <h3 className="study-heading mb-4 font-semibold text-white">
          {cleanMathText(example.title)}
        </h3>
      )}

      {example.scenario && (
        <div className="mb-5 rounded-xl border border-white/10 bg-black/30 p-4 lg:p-5">
          <div className="study-badge mb-1.5 font-semibold uppercase tracking-wide text-indigo-300">
            โจทย์ / สถานการณ์ (Scenario)
          </div>
          <RichText text={stripLeadingBullet(example.scenario)} className="!text-zinc-200" />
        </div>
      )}

      {steps.length > 0 && (
        <ol className="space-y-3.5">
          {steps.map((step, i) => (
            <li
              key={i}
              className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 sm:flex-row sm:items-start lg:p-5"
            >
              <span className="study-badge shrink-0 self-start rounded-lg border border-indigo-400/35 bg-indigo-500/20 px-3 py-1 font-mono font-semibold text-indigo-200">
                Step {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <RichText text={step} />
              </div>
            </li>
          ))}
        </ol>
      )}

      {example.result && (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 lg:p-5">
          <CheckCircle2 size={22} className="mt-1 shrink-0 text-emerald-300" />
          <div className="min-w-0 flex-1">
            <div className="study-badge mb-1 font-semibold text-emerald-200">
              สรุปคำตอบ / Result
            </div>
            <RichText text={stripLeadingBullet(example.result)} className="!text-emerald-50" />
          </div>
        </div>
      )}
    </section>
  );
}

export function CommonPitfallsCard({ pitfalls }: { pitfalls: CommonPitfall[] }) {
  if (!pitfalls.length) return null;

  return (
    <section className="w-full rounded-2xl border border-rose-400/25 bg-[#111218] p-6 lg:p-7">
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <span className="study-badge flex items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/15 px-3.5 py-1 font-semibold text-rose-200">
          <AlertTriangle size={16} /> จุดที่คนชอบพลาด / Common Pitfalls
        </span>
      </div>

      <div className="space-y-4">
        {pitfalls.map((item, i) => (
          <div
            key={i}
            className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-4 lg:p-5"
          >
            <div className="flex items-start gap-3">
              <XCircle size={22} className="mt-1.5 shrink-0 text-rose-400" />
              <div className="study-prose min-w-0 flex-1 font-semibold text-rose-100">
                <span className="mr-1.5 text-rose-300">มักเข้าใจผิด:</span>
                <InlineRich text={stripLeadingBullet(item.mistake)} />
              </div>
            </div>
            <div className="flex items-start gap-3 border-t border-white/[0.07] pt-3">
              <CheckCircle2 size={22} className="mt-1.5 shrink-0 text-emerald-400" />
              <div className="min-w-0 flex-1">
                <RichText text={stripLeadingBullet(item.explanation)} className="!text-zinc-200" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
