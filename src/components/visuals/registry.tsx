"use client";

import type { ComponentType } from "react";
import { BookOpen, GitBranch, Layers, Network } from "lucide-react";
import type { TextSummaryVisualSpec, VisualSpec } from "@/types/lesson";
import { cleanMathText, InlineRich } from "@/components/ui/RichText";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { StepFlowVisual } from "./StepFlowVisual";
import { CompareMatrixVisual } from "./CompareMatrixVisual";
import { InteractiveDiagramVisual } from "./InteractiveDiagramVisual";

type SpecOf<T extends VisualSpec["type"]> = Extract<VisualSpec, { type: T }>;

interface RegistryEntry<T extends VisualSpec["type"]> {
  label: string;
  icon: ComponentType<{ size?: number }>;
  Component: ComponentType<{ spec: SpecOf<T> }>;
}

function TextSummaryFallbackVisual({ spec }: { spec: TextSummaryVisualSpec }) {
  return (
    <div className="lectra-inset space-y-3 rounded-2xl border border-[var(--border-subtle)] p-5 lg:p-6">
      {spec.summary && (
        <p className="study-prose text-[var(--text-primary)]">
          <InlineRich text={spec.summary} />
        </p>
      )}
      {spec.highlights.length > 0 && (
        <ul className="study-prose space-y-2 border-t border-[var(--border-divider)] pt-3 text-[var(--text-primary)]">
          {spec.highlights.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span
                className="mt-[0.72em] h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: "var(--accent)" }}
              />
              <span>
                <InlineRich text={item} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Phase 2 plug-in point: add a new template by adding an entry here (and its type in types/lesson.ts). */
export const VISUAL_REGISTRY: { [K in VisualSpec["type"]]: RegistryEntry<K> } = {
  step_flow: { label: "Step Flow", icon: GitBranch, Component: StepFlowVisual },
  compare_matrix: { label: "Compare", icon: Layers, Component: CompareMatrixVisual },
  interactive_diagram: {
    label: "Interactive Diagram",
    icon: Network,
    Component: InteractiveDiagramVisual,
  },
  text_summary: {
    label: "Concept Summary",
    icon: BookOpen,
    Component: TextSummaryFallbackVisual,
  },
};

export function VisualRenderer({ spec }: { spec: VisualSpec }) {
  const entry = VISUAL_REGISTRY[spec.type] as RegistryEntry<typeof spec.type> | undefined;
  if (!entry) {
    return (
      <div className="lectra-card rounded-2xl border border-[var(--border-card)] p-5 text-sm text-[var(--text-muted)]">
        Unsupported visual type.
      </div>
    );
  }
  const Icon = entry.icon;
  const Comp = entry.Component as ComponentType<{ spec: VisualSpec }>;

  return (
    <section className="lectra-card lectra-print-avoid relative w-full overflow-hidden rounded-2xl border border-[var(--border-card)] p-6 lg:p-7">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: "var(--accent)" }}
      />
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="study-heading font-semibold tracking-tight text-[var(--text-primary)]">
            {cleanMathText(spec.title)}
          </h3>
          {spec.subtitle && (
            <p className="study-node-label mt-1 text-[var(--text-secondary)]">
              {cleanMathText(spec.subtitle)}
            </p>
          )}
        </div>
        <span
          className="study-badge inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1 font-medium"
          style={{
            borderColor: "var(--accent-border)",
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent-ink)",
          }}
        >
          <Icon size={15} />
          {entry.label}
        </span>
      </div>
      <ErrorBoundary
        resetKey={`${spec.type}-${spec.title}`}
        fallbackTitle="Visualizer couldn't render this diagram"
        fallbackDescription="The lesson notes below are unaffected. Click Try again to reload the interactive view."
      >
        <Comp spec={spec} />
      </ErrorBoundary>
    </section>
  );
}
