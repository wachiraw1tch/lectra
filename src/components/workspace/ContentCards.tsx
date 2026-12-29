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
    <section className="lectra-card lectra-print-avoid relative overflow-hidden rounded-2xl border border-[var(--border-card)] p-6 lg:p-8">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: "var(--info-bar)" }}
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
        <span
          className="study-badge inline-flex items-center gap-2 rounded-full border px-3.5 py-1 font-semibold"
          style={{
            borderColor: "var(--info-border)",
            backgroundColor: "var(--info-soft)",
            color: "var(--info-ink)",
          }}
        >
          <Puzzle size={15} style={{ color: "var(--info)" }} />
          จากสไลด์ / Core
        </span>
        {label && (
          <span className="study-badge rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-muted)] px-3 py-1 font-mono text-[var(--text-secondary)]">
            {label}
          </span>
        )}
      </div>

      <RichText text={module.coreContent.summary} />

      {cleanedPoints.length > 0 && (
        <div className="mt-6 border-t border-[var(--border-divider)] pt-5">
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
    <section className="lectra-card lectra-print-avoid relative overflow-hidden rounded-2xl border border-[var(--border-card)] p-6 lg:p-8">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: "var(--success-bar)" }}
      />
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <span
          className="study-badge inline-flex items-center gap-2 rounded-full border px-3.5 py-1 font-semibold"
          style={{
            borderColor: "var(--success-border)",
            backgroundColor: "var(--success-soft)",
            color: "var(--success-ink)",
          }}
        >
          <Sparkles size={15} style={{ color: "var(--success)" }} />
          สอนเสริม / Deep Dive
        </span>
      </div>

      {gapIdentified && (
        <div
          className="study-prose relative mb-5 overflow-hidden rounded-xl border py-3.5 pl-5 pr-4 text-[var(--text-primary)]"
          style={{
            borderColor: "var(--warning-border)",
            backgroundColor: "var(--warning-soft)",
          }}
        >
          <span
            aria-hidden
            className="absolute bottom-0 left-0 top-0 w-1"
            style={{ background: "var(--warning-bar)" }}
          />
          <span className="font-semibold" style={{ color: "var(--warning-ink)" }}>
            Gap bridged:{" "}
          </span>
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
        <div
          className="mt-6 flex items-start gap-3.5 rounded-2xl border p-4 lg:p-5"
          style={{
            borderColor: "var(--success-border)",
            backgroundColor: "var(--success-soft)",
          }}
        >
          <span
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-[var(--bg-card)]"
            style={{
              borderColor: "var(--success-border)",
              color: "var(--success)",
            }}
          >
            <Lightbulb size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div
              className="study-badge mb-1 font-semibold uppercase tracking-wider"
              style={{ color: "var(--success-ink)" }}
            >
              ภาพเปรียบเทียบ / Analogy
            </div>
            <RichText text={stripLeadingBullet(analogy)} />
          </div>
        </div>
      )}
    </section>
  );
}

export function WorkedExampleCard({ example }: { example: WorkedExample }) {
  const steps = example.steps.map(cleanStepText).filter(Boolean);

  return (
    <section className="lectra-card relative w-full overflow-hidden rounded-2xl border border-[var(--border-card)] p-6 lg:p-8">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: "var(--accent)" }}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <span
          className="study-badge inline-flex items-center gap-2 rounded-full border px-3.5 py-1 font-semibold"
          style={{
            borderColor: "var(--accent-border)",
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent-ink)",
          }}
        >
          <Calculator size={15} style={{ color: "var(--accent)" }} />
          ตัวอย่างพาทำทีละขั้น / Worked Example
        </span>
      </div>

      {example.title && (
        <h3 className="study-heading mb-5 font-semibold tracking-tight text-[var(--text-primary)]">
          {cleanMathText(example.title)}
        </h3>
      )}

      {/* Scenario well */}
      {example.scenario && (
        <div className="lectra-inset lectra-print-avoid mb-7 rounded-2xl border border-[var(--border-subtle)] p-5 lg:p-6">
          <div
            className="study-badge mb-2 font-semibold uppercase tracking-[0.12em]"
            style={{ color: "var(--accent-ink)" }}
          >
            โจทย์ / สถานการณ์ (Scenario)
          </div>
          <RichText text={stripLeadingBullet(example.scenario)} />
        </div>
      )}

      {/* Structured Vertical Timeline / Stepper */}
      {steps.length > 0 && (
        <ol className="relative space-y-4">
          {steps.map((step, i) => {
            const isLast = i === steps.length - 1;
            return (
              <li key={i} className="lectra-print-avoid relative flex items-start gap-4 sm:gap-5">
                {/* Timeline rail + clean editorial step badge */}
                <div className="relative flex flex-col items-center self-stretch">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border font-mono text-sm font-bold"
                    style={{
                      borderColor: "var(--accent-border-strong)",
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent-ink)",
                    }}
                  >
                    {i + 1}
                  </span>
                  {!isLast && (
                    <span
                      aria-hidden
                      className="mt-2 w-px flex-1 bg-[var(--border-strong)]"
                    />
                  )}
                </div>

                {/* Step card */}
                <div className="min-w-0 flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-4 transition hover:border-[var(--border-strong)] lg:p-5">
                  <div
                    className="study-badge mb-1.5 font-mono font-semibold uppercase tracking-wider"
                    style={{ color: "var(--accent-ink)" }}
                  >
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
        <div
          className="lectra-print-avoid mt-7 flex items-start gap-3.5 rounded-2xl border p-5 lg:p-6"
          style={{
            borderColor: "var(--success-border)",
            backgroundColor: "var(--success-soft)",
          }}
        >
          <span
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-[var(--bg-card)]"
            style={{
              borderColor: "var(--success-border)",
              color: "var(--success)",
            }}
          >
            <CheckCircle2 size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div
              className="study-badge mb-1 font-semibold uppercase tracking-wider"
              style={{ color: "var(--success-ink)" }}
            >
              สรุปคำตอบ / Result
            </div>
            <RichText text={stripLeadingBullet(example.result)} />
          </div>
        </div>
      )}
    </section>
  );
}

export function CommonPitfallsCard({ pitfalls }: { pitfalls: CommonPitfall[] }) {
  if (!pitfalls.length) return null;

  return (
    <section className="lectra-card relative w-full overflow-hidden rounded-2xl border border-[var(--border-card)] p-6 lg:p-8">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: "var(--danger-bar)" }}
      />
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <span
          className="study-badge inline-flex items-center gap-2 rounded-full border px-3.5 py-1 font-semibold"
          style={{
            borderColor: "var(--danger-border)",
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger-ink)",
          }}
        >
          <AlertTriangle size={15} style={{ color: "var(--danger)" }} />
          จุดที่คนชอบพลาด / Common Pitfalls
        </span>
      </div>

      <div className="space-y-4">
        {pitfalls.map((item, i) => (
          <div
            key={i}
            className="lectra-print-avoid grid grid-cols-1 overflow-hidden rounded-2xl border border-[var(--border-subtle)] xl:grid-cols-2"
          >
            {/* Misconception column */}
            <div
              className="border-b border-[var(--border-subtle)] p-5 xl:border-b-0 xl:border-r lg:p-6"
              style={{ backgroundColor: "var(--danger-soft)" }}
            >
              <div
                className="study-badge mb-2 inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider"
                style={{ color: "var(--danger-ink)" }}
              >
                <XCircle size={15} style={{ color: "var(--danger)" }} />
                มักเข้าใจผิด / Misconception
              </div>
              <div className="study-prose font-medium text-[var(--text-primary)]">
                <InlineRich text={stripLeadingBullet(item.mistake)} />
              </div>
            </div>

            {/* Correction column */}
            <div
              className="p-5 lg:p-6"
              style={{ backgroundColor: "var(--success-soft)" }}
            >
              <div
                className="study-badge mb-2 inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider"
                style={{ color: "var(--success-ink)" }}
              >
                <CheckCircle2 size={15} style={{ color: "var(--success)" }} />
                ที่ถูกต้อง / Correction
              </div>
              <RichText text={stripLeadingBullet(item.explanation)} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
