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
    <section className="lectra-card relative overflow-hidden rounded-2xl border border-sky-400/20 p-6 lg:p-7">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-sky-400/75 via-sky-400/25 to-transparent"
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
        <span className="study-badge inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/[0.13] px-3.5 py-1 font-semibold text-sky-200">
          <Puzzle size={15} />
          จากสไลด์ / Core
        </span>
        {label && (
          <span className="study-badge rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 font-mono text-zinc-400">
            {label}
          </span>
        )}
      </div>

      <RichText text={module.coreContent.summary} />

      {cleanedPoints.length > 0 && (
        <div className="mt-5 border-t border-white/[0.07] pt-5">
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
    <section className="lectra-card relative overflow-hidden rounded-2xl border border-emerald-400/20 p-6 lg:p-7">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400/75 via-emerald-400/25 to-transparent"
      />
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <span className="study-badge inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/[0.13] px-3.5 py-1 font-semibold text-emerald-200">
          <Sparkles size={15} />
          สอนเสริม / Deep Dive
        </span>
      </div>

      {gapIdentified && (
        <div className="study-prose relative mb-5 overflow-hidden rounded-xl border border-amber-400/25 bg-amber-500/[0.07] py-3.5 pl-5 pr-4 text-amber-100/95">
          <span
            aria-hidden
            className="absolute bottom-0 left-0 top-0 w-1 bg-amber-400/80"
          />
          <span className="font-semibold text-amber-200">Gap bridged: </span>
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
        <div className="mt-6 flex items-start gap-3.5 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] p-4 lg:p-5">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
            <Lightbulb size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="study-badge mb-1 font-semibold uppercase tracking-wider text-emerald-300">
              ภาพเปรียบเทียบ / Analogy
            </div>
            <RichText text={stripLeadingBullet(analogy)} className="!text-emerald-50/95" />
          </div>
        </div>
      )}
    </section>
  );
}

export function WorkedExampleCard({ example }: { example: WorkedExample }) {
  const steps = example.steps.map(cleanStepText).filter(Boolean);

  return (
    <section className="lectra-card relative w-full overflow-hidden rounded-2xl border border-indigo-400/25 p-6 lg:p-8">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-indigo-400/80 via-violet-400/50 to-transparent"
      />
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <span className="study-badge inline-flex items-center gap-2 rounded-full border border-indigo-400/35 bg-indigo-500/[0.15] px-3.5 py-1 font-semibold text-indigo-200">
          <Calculator size={15} />
          ตัวอย่างพาทำทีละขั้น / Worked Example
        </span>
      </div>

      {example.title && (
        <h3 className="study-heading mb-5 font-semibold tracking-tight text-white">
          {cleanMathText(example.title)}
        </h3>
      )}

      {/* Scenario well */}
      {example.scenario && (
        <div className="mb-7 rounded-2xl border border-white/[0.08] bg-[#08090f]/80 p-5 lg:p-6">
          <div className="study-badge mb-2 font-semibold uppercase tracking-[0.12em] text-indigo-300">
            โจทย์ / สถานการณ์ (Scenario)
          </div>
          <RichText text={stripLeadingBullet(example.scenario)} className="!text-zinc-100" />
        </div>
      )}

      {/* Structured Vertical Timeline / Stepper */}
      {steps.length > 0 && (
        <ol className="relative space-y-4">
          {steps.map((step, i) => {
            const isLast = i === steps.length - 1;
            return (
              <li key={i} className="relative flex items-start gap-4 sm:gap-5">
                {/* Timeline rail + numbered node */}
                <div className="relative flex flex-col items-center self-stretch">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-400/40 bg-indigo-500/20 font-mono text-sm font-bold text-indigo-100 shadow-[0_0_20px_-6px_rgba(99,102,241,0.7)]">
                    {i + 1}
                  </span>
                  {!isLast && (
                    <span
                      aria-hidden
                      className="mt-2 w-px flex-1 bg-gradient-to-b from-indigo-400/40 via-white/15 to-white/5"
                    />
                  )}
                </div>

                {/* Step card */}
                <div className="min-w-0 flex-1 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 transition hover:border-white/[0.13] lg:p-5">
                  <div className="study-badge mb-1.5 font-mono font-semibold uppercase tracking-wider text-indigo-300/90">
                    Step {i + 1}
                  </div>
                  <RichText text={step} />
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* Standout Result summary banner */}
      {example.result && (
        <div className="mt-7 flex items-start gap-3.5 rounded-2xl border border-emerald-400/35 bg-gradient-to-r from-emerald-500/[0.14] via-emerald-500/[0.08] to-transparent p-5 lg:p-6">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/20 text-emerald-300">
            <CheckCircle2 size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="study-badge mb-1 font-semibold uppercase tracking-wider text-emerald-300">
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
    <section className="lectra-card relative w-full overflow-hidden rounded-2xl border border-rose-400/25 p-6 lg:p-8">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-rose-400/80 via-amber-400/45 to-transparent"
      />
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <span className="study-badge inline-flex items-center gap-2 rounded-full border border-rose-400/35 bg-rose-500/[0.14] px-3.5 py-1 font-semibold text-rose-200">
          <AlertTriangle size={15} />
          จุดที่คนชอบพลาด / Common Pitfalls
        </span>
      </div>

      <div className="space-y-4">
        {pitfalls.map((item, i) => (
          <div
            key={i}
            className="grid grid-cols-1 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0b11]/70 xl:grid-cols-2"
          >
            {/* Misconception column */}
            <div className="border-b border-white/[0.07] bg-rose-500/[0.05] p-5 xl:border-b-0 xl:border-r lg:p-6">
              <div className="study-badge mb-2 inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-rose-300">
                <XCircle size={15} />
                มักเข้าใจผิด / Misconception
              </div>
              <div className="study-prose font-medium text-rose-100">
                <InlineRich text={stripLeadingBullet(item.mistake)} />
              </div>
            </div>

            {/* Correction column */}
            <div className="bg-emerald-500/[0.03] p-5 lg:p-6">
              <div className="study-badge mb-2 inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-emerald-300">
                <CheckCircle2 size={15} />
                ที่ถูกต้อง / Correction
              </div>
              <RichText text={stripLeadingBullet(item.explanation)} className="!text-zinc-100" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
