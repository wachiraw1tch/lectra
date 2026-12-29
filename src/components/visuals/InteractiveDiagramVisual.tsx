"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { InteractiveDiagramVisualSpec } from "@/types/lesson";
import { cleanMathText, InlineRich } from "@/components/ui/RichText";

type Edge = { from: string; to: string; label: string };
type Rect = { x: number; y: number; w: number; h: number };

const LAYERS = ["top", "middle", "bottom"] as const;

/**
 * Defensively sanitizes diagram lane/layer labels so degenerate LLM output can never
 * turn a tier header into a wall of text:
 * - Hides the label completely if raw output exceeds 60 chars (degenerate runaway text).
 * - Strips anything after ":" or repeated dashes ("--", " - ").
 * - Truncates cleanly if still longer than 36 chars.
 */
function sanitizeLaneLabel(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = cleanMathText(raw).trim();
  if (!trimmed || trimmed.length > 60) return null;
  const cleaned = trimmed
    .split(/[:\n]|--|- -|\s-\s/)[0]
    .replace(/[-–—]+$/, "")
    .trim();
  if (!cleaned) return null;
  return cleaned.length > 36 ? `${cleaned.slice(0, 35).trimEnd()}…` : cleaned;
}

function computeEdgeGeometry(a: Rect, b: Rect) {
  const ax = a.x + a.w / 2;
  const bx = b.x + b.w / 2;
  const sameRow = Math.abs(b.y + b.h / 2 - (a.y + a.h / 2)) < Math.max(a.h, b.h) * 0.6;

  if (sameRow) {
    const goingLeft = bx < ax;
    const x1 = goingLeft ? a.x : a.x + a.w;
    const x2 = goingLeft ? b.x + b.w : b.x;
    const y = a.y + a.h / 2;
    const gap = Math.abs(x2 - x1);
    const mx = (x1 + x2) / 2;

    if (gap >= 110) {
      // Wide gap: clean horizontal arrow with label floating neatly above the midpoint.
      return {
        d: `M ${x1} ${y} L ${x2} ${y}`,
        lx: mx,
        ly: y - 18,
      };
    }

    // Tighter horizontal gap or non-adjacent jump: arc gently above both node boxes.
    const topY = Math.min(a.y, b.y);
    const controlY = Math.max(18, topY - 34);
    const startX = ax;
    const endX = bx;
    return {
      d: `M ${startX} ${a.y} Q ${mx} ${controlY}, ${endX} ${b.y}`,
      lx: mx,
      ly: Math.max(14, (topY + controlY) / 2 - 4),
    };
  }

  const goingDown = b.y > a.y;
  const y1 = goingDown ? a.y + a.h : a.y;
  const y2 = goingDown ? b.y : b.y + b.h;
  const my = (y1 + y2) / 2;
  return {
    d: `M ${ax} ${y1} C ${ax} ${my}, ${bx} ${my}, ${bx} ${y2}`,
    lx: (ax + bx) / 2,
    ly: my,
  };
}

export function InteractiveDiagramVisual({ spec }: { spec: InteractiveDiagramVisualSpec }) {
  const [selected, setSelected] = useState<string>(spec.nodes[0].id);
  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [rects, setRects] = useState<Record<string, Rect>>({});
  const [size, setSize] = useState({ w: 0, h: 0 });

  const edges: Edge[] = useMemo(
    () =>
      spec.nodes.flatMap((n) =>
        n.connectsTo.map((c) => ({ from: n.id, to: c.targetId, label: c.relationLabel })),
      ),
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
  const labelOf = (id: string) => cleanMathText(spec.nodes.find((n) => n.id === id)?.label ?? id);

  const edgeRenderData = useMemo(() => {
    const list: {
      key: string;
      d: string;
      lx: number;
      ly: number;
      label: string;
      hot: boolean;
    }[] = [];

    edges.forEach((e, i) => {
      const a = rects[e.from];
      const b = rects[e.to];
      if (!a || !b) return;
      const geom = computeEdgeGeometry(a, b);
      const hot = e.from === node.id || e.to === node.id;
      list.push({
        key: `${e.from}-${e.to}-${i}`,
        d: geom.d,
        lx: geom.lx,
        ly: geom.ly,
        label: cleanMathText(e.label),
        hot,
      });
    });

    // De-collide nearby active edge label pills so arrows never overlap each other's text.
    const placed: { x: number; y: number }[] = [];
    for (const item of list) {
      if (!item.hot || !item.label) continue;
      for (const prev of placed) {
        if (Math.abs(item.lx - prev.x) < 90 && Math.abs(item.ly - prev.y) < 26) {
          item.ly = prev.y + 26;
        }
      }
      placed.push({ x: item.lx, y: item.ly });
    }

    return list;
  }, [edges, rects, node.id]);

  return (
    <div className="space-y-4">
      <div
        ref={containerRef}
        className="relative space-y-16 rounded-xl border border-white/10 bg-black/30 px-6 py-8"
      >
        {/* Arrow layer sits cleanly behind node boxes */}
        <svg className="pointer-events-none absolute inset-0 z-0" width={size.w} height={size.h}>
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
            </marker>
          </defs>
          {edgeRenderData.map((e) => (
            <g
              key={e.key}
              className={e.hot ? "text-indigo-300" : "text-white/15"}
              style={{ transition: "color .2s" }}
            >
              <motion.path
                d={e.d}
                fill="none"
                stroke="currentColor"
                strokeWidth={e.hot ? 2 : 1.2}
                strokeDasharray={e.hot ? "0" : "4 4"}
                markerEnd="url(#arrow)"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.7 }}
              />
            </g>
          ))}
        </svg>

        {/* Active edge pills float cleanly above arrows with opaque dark backdrop */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {edgeRenderData.map(
            (e) =>
              e.hot &&
              e.label && (
                <span
                  key={`lbl-${e.key}`}
                  style={{ left: e.lx, top: e.ly }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-indigo-400/45 bg-[#0d0f18]/95 px-2.5 py-0.5 text-xs font-medium text-indigo-100 shadow-lg backdrop-blur-sm"
                >
                  {e.label}
                </span>
              ),
          )}
        </div>

        {LAYERS.map((layer) => {
          const nodes = spec.nodes.filter((n) => n.layer === layer);
          if (!nodes.length) return null;
          const laneLabel = sanitizeLaneLabel(spec.layerLabels?.[layer]);
          return (
            <div key={layer}>
              {laneLabel && (
                <div
                  title={laneLabel}
                  className="mb-3 max-w-[240px] truncate whitespace-nowrap text-[11px] font-semibold uppercase tracking-widest text-zinc-500"
                >
                  {laneLabel}
                </div>
              )}
              <div className="relative z-10 flex flex-wrap justify-center gap-x-12 gap-y-8">
                {nodes.map((n) => {
                  const isSel = n.id === node.id;
                  const dim = !related.has(n.id);
                  return (
                    <motion.button
                      key={n.id}
                      ref={(el) => {
                        nodeRefs.current[n.id] = el;
                      }}
                      onClick={() => setSelected(n.id)}
                      animate={{ opacity: dim ? 0.35 : 1, scale: isSel ? 1.04 : 1 }}
                      whileHover={{ scale: 1.04 }}
                      className={`min-w-[150px] rounded-xl border px-4 py-3 text-left transition-colors ${
                        isSel
                          ? "border-indigo-400/70 bg-indigo-500/20"
                          : "border-white/10 bg-[#13141c] hover:border-white/25"
                      }`}
                    >
                      <div className="study-node-label font-semibold text-zinc-100">
                        {cleanMathText(n.label)}
                      </div>
                      <div className="study-node-sublabel mt-0.5 text-zinc-400">
                        {cleanMathText(n.summary)}
                      </div>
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
          <h4 className="study-heading font-semibold text-white">{cleanMathText(node.label)}</h4>
          <p className="study-prose mt-2 text-zinc-200">
            <InlineRich text={node.detail} />
          </p>
          {(node.connectsTo.length > 0 || incoming.length > 0) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {node.connectsTo.map((c) => (
                <button
                  key={`o-${c.targetId}`}
                  onClick={() => setSelected(c.targetId)}
                  className="study-badge rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3.5 py-1.5 text-indigo-200 hover:bg-indigo-500/20"
                >
                  → {labelOf(c.targetId)}{" "}
                  <span className="text-indigo-300/60">({cleanMathText(c.relationLabel)})</span>
                </button>
              ))}
              {incoming.map((e) => (
                <button
                  key={`i-${e.from}`}
                  onClick={() => setSelected(e.from)}
                  className="study-badge rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-zinc-300 hover:bg-white/10"
                >
                  ← {labelOf(e.from)}{" "}
                  <span className="text-zinc-500">({cleanMathText(e.label)})</span>
                </button>
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
