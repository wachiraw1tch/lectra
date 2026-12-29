"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { InteractiveDiagramVisualSpec } from "@/types/lesson";
import { InlineRich } from "@/components/ui/RichText";

type Edge = { from: string; to: string; label: string };
type Rect = { x: number; y: number; w: number; h: number };

const LAYERS = ["top", "middle", "bottom"] as const;
const LAYER_LABEL = { top: "Client", middle: "Network / Edge", bottom: "Backend" } as const;

export function InteractiveDiagramVisual({ spec }: { spec: InteractiveDiagramVisualSpec }) {
  const [selected, setSelected] = useState<string>(spec.nodes[0].id);
  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [rects, setRects] = useState<Record<string, Rect>>({});
  const [size, setSize] = useState({ w: 0, h: 0 });

  const edges: Edge[] = useMemo(
    () => spec.nodes.flatMap((n) => n.connectsTo.map((c) => ({ from: n.id, to: c.targetId, label: c.relationLabel }))),
    [spec.nodes],
  );

  const measure = useCallback(() => {
    const c = containerRef.current;
    if (!c) return;
    const cb = c.getBoundingClientRect();
    const next: Record<string, Rect> = {};
    for (const [id, el] of Object.entries(nodeRefs.current)) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      next[id] = { x: r.left - cb.left, y: r.top - cb.top, w: r.width, h: r.height };
    }
    setRects(next);
    setSize({ w: cb.width, h: cb.height });
  }, []);

  useLayoutEffect(() => {
    measure();
    const c = containerRef.current;
    if (!c) return;
    const ro = new ResizeObserver(measure);
    ro.observe(c);
    return () => ro.disconnect();
  }, [measure]);

  const node = spec.nodes.find((n) => n.id === selected) ?? spec.nodes[0];
  const related = new Set<string>([node.id]);
  edges.forEach((e) => {
    if (e.from === node.id) related.add(e.to);
    if (e.to === node.id) related.add(e.from);
  });
  const incoming = edges.filter((e) => e.to === node.id);
  const label = (id: string) => spec.nodes.find((n) => n.id === id)?.label ?? id;

  const path = (a: Rect, b: Rect) => {
    const ax = a.x + a.w / 2;
    const bx = b.x + b.w / 2;
    const down = b.y > a.y + a.h / 2;
    const sameRow = Math.abs(b.y - a.y) < 8;
    if (sameRow) {
      const left = bx < ax;
      const x1 = left ? a.x : a.x + a.w;
      const x2 = left ? b.x + b.w : b.x;
      const y = a.y + a.h / 2;
      return { d: `M ${x1} ${y} L ${x2} ${y}`, lx: (x1 + x2) / 2, ly: y - 6 };
    }
    const y1 = down ? a.y + a.h : a.y;
    const y2 = down ? b.y : b.y + b.h;
    const my = (y1 + y2) / 2;
    return { d: `M ${ax} ${y1} C ${ax} ${my}, ${bx} ${my}, ${bx} ${y2}`, lx: (ax + bx) / 2, ly: my };
  };

  return (
    <div className="space-y-4">
      <div ref={containerRef} className="relative space-y-8 rounded-xl border border-white/10 bg-black/30 p-4">
        <svg className="pointer-events-none absolute inset-0" width={size.w} height={size.h}>
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
            </marker>
          </defs>
          {edges.map((e, i) => {
            const a = rects[e.from];
            const b = rects[e.to];
            if (!a || !b) return null;
            const p = path(a, b);
            const hot = e.from === node.id || e.to === node.id;
            return (
              <g key={i} className={hot ? "text-indigo-300" : "text-white/15"} style={{ transition: "color .2s" }}>
                <motion.path
                  d={p.d}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={hot ? 2 : 1.2}
                  strokeDasharray={hot ? "0" : "4 4"}
                  markerEnd="url(#arrow)"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.7 }}
                />
                {hot && (
                  <text x={p.lx} y={p.ly} textAnchor="middle" className="fill-indigo-200 text-[11px]" style={{ paintOrder: "stroke", stroke: "#09090B", strokeWidth: 4 }}>
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {LAYERS.map((layer) => {
          const nodes = spec.nodes.filter((n) => n.layer === layer);
          if (!nodes.length) return null;
          return (
            <div key={layer}>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">{LAYER_LABEL[layer]}</div>
              <div className="relative z-10 flex flex-wrap justify-center gap-4">
                {nodes.map((n) => {
                  const isSel = n.id === node.id;
                  const dim = !related.has(n.id);
                  return (
                    <motion.button
                      key={n.id}
                      ref={(el) => { nodeRefs.current[n.id] = el; }}
                      onClick={() => setSelected(n.id)}
                      animate={{ opacity: dim ? 0.35 : 1, scale: isSel ? 1.05 : 1 }}
                      whileHover={{ scale: 1.05 }}
                      className={`min-w-[130px] rounded-xl border px-4 py-3 text-left transition-colors ${
                        isSel ? "border-indigo-400/70 bg-indigo-500/20" : "border-white/10 bg-[#13141c] hover:border-white/25"
                      }`}
                    >
                      <div className="study-node-label font-semibold text-zinc-100">{n.label}</div>
                      <div className="study-node-sublabel mt-0.5 text-zinc-400">{n.summary}</div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={node.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="rounded-xl border border-white/10 bg-white/[0.03] p-5 lg:p-6"
        >
          <h4 className="study-heading font-semibold text-white">{node.label}</h4>
          <p className="study-prose mt-2 text-zinc-200"><InlineRich text={node.detail} /></p>
          {(node.connectsTo.length > 0 || incoming.length > 0) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {node.connectsTo.map((c) => (
                <button key={`o-${c.targetId}`} onClick={() => setSelected(c.targetId)} className="study-badge rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3.5 py-1.5 text-indigo-200 hover:bg-indigo-500/20">
                  → {label(c.targetId)} <span className="text-indigo-300/60">({c.relationLabel})</span>
                </button>
              ))}
              {incoming.map((e) => (
                <button key={`i-${e.from}`} onClick={() => setSelected(e.from)} className="study-badge rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-zinc-300 hover:bg-white/10">
                  ← {label(e.from)} <span className="text-zinc-500">({e.label})</span>
                </button>
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
