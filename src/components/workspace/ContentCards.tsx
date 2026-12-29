import { Lightbulb, Puzzle, Sparkles } from "lucide-react";
import type { LessonModule } from "@/types/lesson";
import { InlineRich, RichText, stripLeadingBullet } from "@/components/ui/RichText";

function slideLabel(slides: number[]) {
  if (!slides.length) return null;
  const a = slides[0];
  const b = slides[slides.length - 1];
  return a === b ? `Slide ${a}` : `Slides ${a}–${b}`;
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
          <InlineRich text={gapIdentified} />
        </div>
      )}
      <RichText text={explanation} />
      {analogy && (
        <div className="mt-5 flex gap-3 rounded-xl bg-emerald-500/10 p-4">
          <Lightbulb size={20} className="mt-1.5 shrink-0 text-emerald-300" />
          <RichText text={analogy} className="!text-emerald-100/95" />
        </div>
      )}
    </section>
  );
}
