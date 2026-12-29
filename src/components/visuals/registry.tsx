"use client";

import type { ComponentType } from "react";
import { GitBranch, Layers, Network } from "lucide-react";
import type { VisualSpec } from "@/types/lesson";
import { cleanMathText } from "@/components/ui/RichText";
import { StepFlowVisual } from "./StepFlowVisual";
import { CompareMatrixVisual } from "./CompareMatrixVisual";
import { InteractiveDiagramVisual } from "./InteractiveDiagramVisual";

type SpecOf<T extends VisualSpec["type"]> = Extract<VisualSpec, { type: T }>;

interface RegistryEntry<T extends VisualSpec["type"]> {
  label: string;
  icon: ComponentType<{ size?: number }>;
  Component: ComponentType<{ spec: SpecOf<T> }>;
}

/** Phase 2 plug-in point: add a new template by adding an entry here (and its type in types/lesson.ts). */
export const VISUAL_REGISTRY: { [K in VisualSpec["type"]]: RegistryEntry<K> } = {
  step_flow: { label: "Step Flow", icon: GitBranch, Component: StepFlowVisual },
  compare_matrix: { label: "Compare", icon: Layers, Component: CompareMatrixVisual },
  interactive_diagram: { label: "Interactive Diagram", icon: Network, Component: InteractiveDiagramVisual },
};

export function VisualRenderer({ spec }: { spec: VisualSpec }) {
  const entry = VISUAL_REGISTRY[spec.type] as RegistryEntry<typeof spec.type> | undefined;
  if (!entry) {
    return <div className="rounded-xl border border-white/10 p-4 text-sm text-zinc-500">Unsupported visual type.</div>;
  }
  const Icon = entry.icon;
  const Comp = entry.Component as ComponentType<{ spec: VisualSpec }>;
  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#111218] p-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h3 className="study-heading font-semibold text-white">{cleanMathText(spec.title)}</h3>
          <p className="study-node-label mt-1 text-zinc-400">{cleanMathText(spec.subtitle)}</p>
        </div>
        <span className="study-badge flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 text-zinc-400">
          <Icon size={15} /> {entry.label}
        </span>
      </div>
      <Comp spec={spec} />
    </section>
  );
}
